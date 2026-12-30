const crypto = require('crypto')
const axios = require('axios')
const mongoose = require('mongoose')
const Cart = require('../models/cartSchema')
const Coupon = require('../models/couponSchema')
const Order = require('../models/orderSchema')
const Product = require('../models/productSchema')
const StoreSettings = require('../models/storeSettingsSchema')
const makePaymentPayload = require('../utils/paymentPayload')
const {
    requirePaymentConfig,
    getAamarPayConfig,
    computeOrderTotals,
    PAYMENT_CURRENCY,
    DEFAULT_FREE_SHIPPING_THRESHOLD,
    DEFAULT_TAX_RATE,
} = require('../utils/paymentPayload')
const { getEffectivePrice, getCartSummary, roundMoney } = require('../utils/cartPricing')
const { queueOrderConfirmationEmail } = require('../utils/emailSender')
const {
    calculateCouponDiscount,
    isCouponExpired,
    getCouponUsageLimit,
    getCouponUsageCount,
    isCouponUsageExhausted,
} = require('../utils/couponPricing')
const {
    normalizeOrderStatus,
    buildStatusFilter,
    transitionOrderStatus,
    findCouponByCode,
    getOrderProductId,
    getOrderLineQuantity,
    reserveOrderStock,
    releaseOrderStock,
    reserveCouponForOrder,
    releaseOrderCoupon,
    applyOrderStockAndCoupon,
    releaseOrderStockAndCoupon,
} = require('../utils/orderHelpers')

const AAMARPAY_TIMEOUT_MS = 15000
const PAID_LIKE_STATUSES = ["paid", "processing", "shipped", "delivered"]
const MERCHANDISE_REVIEW_STATUSES = ["refund_required", "payment_review"]

const fetchWithTimeout = async (url, options = {}, timeoutMs = AAMARPAY_TIMEOUT_MS) => {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

    try {
        if (typeof fetch !== "function") {
            const unsupportedError = new Error("Global fetch is unavailable in this Node runtime")
            unsupportedError.code = "FETCH_UNAVAILABLE"
            throw unsupportedError
        }
        return await fetch(url, { ...options, signal: controller.signal })
    } catch (error) {
        if (error && error.name === "AbortError") {
            const timeoutError = new Error(`Payment gateway request timed out after ${timeoutMs}ms`)
            timeoutError.name = "AbortError"
            timeoutError.code = "GATEWAY_TIMEOUT"
            throw timeoutError
        }
        throw error
    } finally {
        clearTimeout(timeoutId)
    }
}

const parseGatewayJson = (rawText, status) => {
    const text = String(rawText || "").trim()

    if (!text) {
        const emptyError = new Error(`Payment gateway returned an empty response (HTTP ${status})`)
        emptyError.code = "GATEWAY_INVALID_RESPONSE"
        throw emptyError
    }

    try {
        return JSON.parse(text)
    } catch (parseError) {
        const invalidError = new Error(`Payment gateway returned a non-JSON response (HTTP ${status})`)
        invalidError.code = "GATEWAY_INVALID_RESPONSE"
        throw invalidError
    }
}

const requestAamarPay = async (payload) => {
    const { paymentUrl } = getAamarPayConfig()
    const response = await fetchWithTimeout(paymentUrl, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        body: JSON.stringify(payload),
    })

    const rawText = await response.text()

    if (!response.ok) {
        const httpError = new Error(`Payment gateway responded with HTTP ${response.status}`)
        httpError.code = "GATEWAY_HTTP_ERROR"
        httpError.status = response.status
        throw httpError
    }

    return parseGatewayJson(rawText, response.status)
}

const getAvailableStock = (product) => {
    const stock = Number(product?.stock)
    return Number.isFinite(stock) ? stock : 0
}

const getStoreSettingsForPayment = async () => {
    const settings = await StoreSettings.findOne().lean()
    return settings || {
        freeShippingThreshold: DEFAULT_FREE_SHIPPING_THRESHOLD,
        taxRate: DEFAULT_TAX_RATE,
    }
}

const makeTranId = () => `eco_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`

const normalizePaymentMethodKey = (value) => String(value || "").trim().toLowerCase()

const isDemoPaymentEnabled = () =>
    String(process.env.DEMO_PAYMENT_MODE || "").trim().toLowerCase() === "true"

const handlePaymentGatewayError = (res, error, fallbackMessage) => {
    if (error?.name === "AbortError" || error?.code === "GATEWAY_TIMEOUT") {
        return res.status(504).json({
            success: false,
            message: "Payment gateway timed out. Please try again."
        })
    }

    if (error?.code === "PAYMENT_CONFIG_ERROR") {
        return res.status(500).json({
            success: false,
            message: error.message
        })
    }

    if (error?.code === "GATEWAY_INVALID_RESPONSE" || error?.code === "GATEWAY_HTTP_ERROR") {
        return res.status(502).json({
            success: false,
            message: "Payment gateway returned an invalid response. Please try again."
        })
    }

    return res.status(500).json({
        success: false,
        message: fallbackMessage,
        error: error?.message,
    })
}

const getOrderCustomerFields = (body = {}, fallbackOrder = null) => {
    const address = body.shippingAddress && typeof body.shippingAddress === "object"
        ? body.shippingAddress
        : {}

    const existingAddress = fallbackOrder?.shippingAddress || {}

    return {
        fullName: body.cus_name || fallbackOrder?.fullName || "",
        email: body.cus_email || fallbackOrder?.email || "",
        phone: body.cus_phone || fallbackOrder?.phone || "",
        shippingAddress: {
            street: address.street || body.cus_add1 || existingAddress.street || "",
            apartment: address.apartment || body.cus_add2 || existingAddress.apartment || "",
            city: address.city || body.cus_city || existingAddress.city || "",
            postalCode: address.postalCode || body.cus_postcode || existingAddress.postalCode || "",
            country: address.country || existingAddress.country || "Bangladesh"
        }
    }
}

const validateCouponBeforeReservation = ({ coupon, owner, carts, subtotal, allowOwnerReserved = false }) => {
    if (!coupon) {
        return { ok: false, status: 404, message: "Invalid coupon code" }
    }

    if (String(coupon.status || "").toLowerCase() !== "active") {
        return { ok: false, status: 400, message: "Coupon is inactive" }
    }

    if (isCouponExpired(coupon)) {
        return { ok: false, status: 400, message: "Coupon has expired" }
    }

    const alreadyRedeemed = (coupon.redeemCustomers || []).some(
        (customerId) => String(customerId) === String(owner)
    )

    if (allowOwnerReserved) {
        const limit = getCouponUsageLimit(coupon)
        if (limit !== null && getCouponUsageCount(coupon) > limit) {
            return { ok: false, status: 400, message: "Coupon has reached its usage limit" }
        }
    } else {
        if (alreadyRedeemed) {
            return { ok: false, status: 400, message: "You have already used this coupon" }
        }
        if (isCouponUsageExhausted(coupon)) {
            return { ok: false, status: 400, message: "Coupon has reached its usage limit" }
        }
    }

    if (carts) {
        return calculateCouponDiscount({ carts, coupon, subtotal }).then((couponResult) => {
            if (couponResult.eligibleSubtotal <= 0 || couponResult.discount <= 0) {
                return {
                    ok: false,
                    status: 400,
                    message: "Coupon is not applicable to items in your cart"
                }
            }
            if (couponResult.eligibleSubtotal < (Number(coupon.minimumAmount) || 0)) {
                return {
                    ok: false,
                    status: 400,
                    message: `Please add at least ${coupon.minimumAmount} taka to use this coupon.`
                }
            }
            return { ok: true, discount: couponResult.discount, eligibleSubtotal: couponResult.eligibleSubtotal }
        })
    }

    return { ok: true }
}

const getOrderProductsFromCart = (findCart) =>
    findCart.map((item) => {
        const product = item.productId
        const mainImage = (product.images || []).find((image) => image.isMain) || (product.images || [])[0]

        return {
            productId: product._id,
            title: product.title,
            slug: product.slug,
            image: mainImage?.url || "",
            price: getEffectivePrice(product),
            quantity: Number(item.quantity) || 1,
            size: item.size || "",
            color: item.color || "",
            owner: product.owner
        }
    })

// create payment
const paymentController = async (req, res) => {
    let createdOrder = null

    try {
        let { desc, cus_name, cus_email, cus_add1, cus_add2, cus_city, cus_state, cus_postcode, cus_phone, coupon, paymentMethod } = req.body
        const owner = req.user && req.user._id ? req.user._id : null
        const paymentMethodKey = normalizePaymentMethodKey(paymentMethod)
        const isCodPayment = paymentMethodKey === "cod"
        const isManualTransfer = paymentMethodKey === "manual_transfer"
        const isDemoPayment = paymentMethodKey === "demo"
        const manualTrxId = String(req.body.trxId || "").trim()
        const manualSenderNumber = String(req.body.senderNumber || "").trim()

        if (!owner) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            })
        }

        if (!desc || !cus_name || !cus_email || !cus_add1 || !cus_city || !cus_state || !cus_postcode || !cus_phone) {
            return res.status(400).json({
                success: false,
                message: "Please fill all the required fields"
            })
        }

        if (isManualTransfer) {
            if (!manualTrxId) {
                return res.status(400).json({
                    success: false,
                    message: "Please enter the transfer Transaction ID (TrxID)."
                })
            }
            if (!manualSenderNumber) {
                return res.status(400).json({
                    success: false,
                    message: "Please enter the sender number used for the transfer."
                })
            }
        }

        if (isDemoPayment && !isDemoPaymentEnabled()) {
            return res.status(400).json({
                success: false,
                message: "Demo payment mode is currently disabled."
            })
        }

        const normalizedCoupon = coupon ? String(coupon).trim().toUpperCase() : ""

        const [findCart, appliedCoupon, settings] = await Promise.all([
            Cart.find({ owner }).populate('productId').lean(),
            normalizedCoupon ? findCouponByCode(normalizedCoupon) : Promise.resolve(null),
            getStoreSettingsForPayment(),
        ])

        if (!findCart || findCart.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Cart is empty"
            })
        }

        for (const item of findCart) {
            const product = item.productId
            const quantity = Number(item.quantity) || 0

            if (!product || quantity <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "One or more products in your cart are no longer available"
                })
            }

            if (getAvailableStock(product) < quantity) {
                return res.status(400).json({
                    success: false,
                    message: `Insufficient stock for ${product.title}`
                })
            }
        }

        const summary = getCartSummary(findCart)
        const subtotal = summary.subtotal

        let discount = 0

        if (normalizedCoupon) {
            const couponCheck = await validateCouponBeforeReservation({
                coupon: appliedCoupon,
                owner,
                carts: findCart,
                subtotal,
            })

            if (!couponCheck.ok) {
                return res.status(couponCheck.status).json({
                    success: false,
                    message: couponCheck.message
                })
            }

            discount = couponCheck.discount
        }

        const deliveryMethod = req.body.deliveryMethod || req.body.shipping || ""
        const totals = computeOrderTotals({
            subtotal,
            discount,
            settings,
            deliveryMethod,
        })
        const { shippingCost, tax, total } = totals
        const tran_id = makeTranId()

        const customerFields = getOrderCustomerFields(req.body)
        const orderProducts = getOrderProductsFromCart(findCart)

        const saveOrder = new Order({
            tran_id,
            owner,
            amount: total,
            subtotal,
            discount,
            shippingCost,
            tax,
            coupon: appliedCoupon ? appliedCoupon.code : undefined,
            desc,
            paymentMethod: isCodPayment || isManualTransfer || isDemoPayment
                ? paymentMethodKey
                : paymentMethod || "Credit / Debit Card",
            paymentStatus: isManualTransfer ? "verification_pending" : "pending",
            orderStatus: isCodPayment || isManualTransfer ? "confirmed" : "pending",
            trxId: isManualTransfer ? manualTrxId : "",
            senderNumber: isManualTransfer ? manualSenderNumber : "",
            demoPayment: isDemoPayment,
            fullName: customerFields.fullName,
            email: customerFields.email,
            phone: customerFields.phone,
            shippingAddress: customerFields.shippingAddress,
            products: orderProducts,
            status: "pending",
            stockAdjusted: false,
            couponRedeemed: false,
            retryInProgress: false,
        })

        await saveOrder.save()
        createdOrder = saveOrder

        try {
            await reserveOrderStock(saveOrder)
        } catch (stockError) {
            await transitionOrderStatus(saveOrder._id, ["pending"], "failed")
            createdOrder = null
            if (stockError.code === "INSUFFICIENT_STOCK") {
                return res.status(400).json({
                    success: false,
                    message: stockError.message || "Insufficient stock"
                })
            }
            throw stockError
        }

        if (normalizedCoupon) {
            try {
                await reserveCouponForOrder(saveOrder)
            } catch (couponError) {
                await releaseOrderStockAndCoupon(saveOrder)
                await transitionOrderStatus(saveOrder._id, ["pending"], "failed")
                createdOrder = null
                return res.status(400).json({
                    success: false,
                    message: couponError.message || "Coupon could not be applied"
                })
            }
        }

        if (isCodPayment || isManualTransfer) {
            await Cart.deleteMany({ owner })
            queueOrderConfirmationEmail(saveOrder.email, saveOrder)
            createdOrder = null

            return res.status(200).json({
                success: true,
                payment_url: "",
                order: saveOrder,
                message: isCodPayment
                    ? "Order confirmed. Payment is due on delivery."
                    : "Transfer details received. Payment verification is pending."
            })
        }

        if (isDemoPayment) {
            createdOrder = null

            return res.status(200).json({
                success: true,
                payment_url: "",
                order: saveOrder,
                demoPayment: true,
                message: "Demo payment gateway ready."
            })
        }

        const payload = makePaymentPayload({
            tran_id,
            total,
            desc,
            cus_name,
            cus_email,
            cus_add1,
            cus_add2,
            cus_city,
            cus_state,
            cus_postcode,
            cus_phone
        })

        let data
        try {
            data = await requestAamarPay(payload)
        } catch (gatewayError) {
            await releaseOrderStockAndCoupon(saveOrder)
            await transitionOrderStatus(saveOrder._id, ["pending"], "failed")
            createdOrder = null
            throw gatewayError
        }

        const paymentUrl = typeof data?.payment_url === "string" ? data.payment_url.trim() : ""

        if (String(data?.result) !== "true" || !paymentUrl) {
            await releaseOrderStockAndCoupon(saveOrder)
            await transitionOrderStatus(saveOrder._id, ["pending"], "failed")
            createdOrder = null
            return res.status(400).json({
                success: false,
                message: "Payment initiation rejected by gateway",
                details: data,
            })
        }

        createdOrder = null

        return res.status(200).json({
            success: true,
            payment_url: paymentUrl,
            order: saveOrder,
            data,
        })
    } catch (error) {
        if (createdOrder) {
            try {
                await releaseOrderStockAndCoupon(createdOrder)
                await transitionOrderStatus(createdOrder._id, ["pending"], "failed")
            } catch (rollbackError) {
                console.error('[ERROR] Payment initiation rollback failed:', rollbackError?.message || rollbackError)
            }
        }

        console.error(
            "[ERROR] Payment initiation failed:",
            error?.name,
            error?.message
        )

        return handlePaymentGatewayError(res, error, "Internal server error while initiating payment")
    }
}

// verify payment
const paymentVerifyController = async (req, res) => {
    let lockedOrderId = null
    let previousStatus = null
    let finalized = false

    try {
        let { tran_id } = req.params
        const owner = req.user && req.user._id ? req.user._id : null

        if (!owner) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            })
        }

        if (!tran_id) {
            return res.status(400).json({
                success: false,
                message: "Please provide both tran_id and owner"
            })
        }

        if (req.params.owner && String(req.params.owner) !== String(owner)) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to verify this payment"
            })
        }

        const existingOrder = await Order.findOne({ tran_id })

        if (!existingOrder) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            })
        }

        if (String(existingOrder.owner) !== String(owner)) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to verify this payment"
            })
        }

        const existingPaymentMethod = normalizePaymentMethodKey(existingOrder.paymentMethod)

        if (existingPaymentMethod === "cod" || existingPaymentMethod === "manual_transfer") {
            return res.status(200).json({
                success: true,
                message: existingPaymentMethod === "cod"
                    ? "Order confirmed. Payment is due on delivery."
                    : "Transfer details received. Payment verification is pending.",
                order: existingOrder
            })
        }

        if (existingPaymentMethod === "demo") {
            const demoStatus = normalizeOrderStatus(existingOrder.status)

            if (PAID_LIKE_STATUSES.includes(demoStatus)) {
                return res.status(200).json({
                    success: true,
                    message: "Payment Paid",
                    order: existingOrder
                })
            }

            if (demoStatus === "failed") {
                return res.status(400).json({
                    success: false,
                    message: "Payment failed",
                    order: existingOrder
                })
            }

            return res.status(409).json({
                success: false,
                message: "Demo payment has not been completed yet.",
                order: existingOrder
            })
        }

        const currentStatus = normalizeOrderStatus(existingOrder.status)

        if (PAID_LIKE_STATUSES.includes(currentStatus)) {
            return res.status(200).json({
                success: true,
                message: "Payment Paid",
                order: existingOrder
            })
        }

        if (MERCHANDISE_REVIEW_STATUSES.includes(currentStatus)) {
            return res.status(409).json({
                success: false,
                message: "This order requires manual payment review before it can proceed",
                order: existingOrder
            })
        }

        if (currentStatus === "verifying") {
            return res.status(409).json({
                success: false,
                message: "Payment verification is already in progress"
            })
        }

        const claimedOrder = await transitionOrderStatus(
            existingOrder._id,
            ["pending", "failed", "cancelled"],
            "verifying"
        )

        if (!claimedOrder) {
            const latestOrder = await Order.findById(existingOrder._id)
            const latestStatus = normalizeOrderStatus(latestOrder?.status)

            if (latestOrder && PAID_LIKE_STATUSES.includes(latestStatus)) {
                return res.status(200).json({
                    success: true,
                    message: "Payment Paid",
                    order: latestOrder
                })
            }

            return res.status(409).json({
                success: false,
                message: "Payment verification state changed. Please refresh your order.",
                order: latestOrder || existingOrder
            })
        }

        lockedOrderId = claimedOrder._id
        previousStatus = currentStatus
        const order = claimedOrder

        const { storeId, signatureKey } = requirePaymentConfig()
        const { verifyUrl } = getAamarPayConfig()
        const gatewayVerifyUrl = new URL(verifyUrl)
        gatewayVerifyUrl.searchParams.set("request_id", tran_id)
        gatewayVerifyUrl.searchParams.set("store_id", storeId)
        gatewayVerifyUrl.searchParams.set("signature_key", signatureKey)
        gatewayVerifyUrl.searchParams.set("type", "json")

        const response = await axios.get(gatewayVerifyUrl.toString(), {
            timeout: AAMARPAY_TIMEOUT_MS,
            headers: {
                "Content-Type": "application/json",
            },
        })

        if (!response.data || typeof response.data !== "object") {
            const invalidError = new Error("Payment gateway returned an invalid verification response")
            invalidError.code = "GATEWAY_INVALID_RESPONSE"
            throw invalidError
        }

        const payStatus = response.data.pay_status
        const payStatusLower = String(payStatus || "").trim().toLowerCase()

        if (["failed", "cancelled", "canceled"].includes(payStatusLower)) {
            await releaseOrderStockAndCoupon(order)
            const updatedOrder = await transitionOrderStatus(order._id, ["verifying"], "failed", {
                paymentStatus: "failed",
                orderStatus: "failed"
            })
            finalized = true
            if (updatedOrder) {
                updatedOrder.stockAdjusted = false
                updatedOrder.couponRedeemed = false
            }
            return res.status(400).json({
                success: false,
                message: "Payment failed",
                order: updatedOrder || order
            })
        }

        if (payStatusLower === "successful" || payStatusLower === "success") {
            const expectedAmount = Number(order.amount)
            const paidAmount = Number(response.data.amount)
            const expectedCurrency = PAYMENT_CURRENCY
            const paidCurrency = String(
                response.data.currency || response.data.currency_alpha || ""
            ).trim().toUpperCase()

            const amountMismatch =
                !Number.isFinite(expectedAmount) ||
                !Number.isFinite(paidAmount) ||
                Math.abs(paidAmount - expectedAmount) > 0.01
            const currencyMismatch = !paidCurrency || paidCurrency !== expectedCurrency

            if (amountMismatch || currencyMismatch) {
                console.error(
                    '[ERROR] Payment verification mismatch for order',
                    tran_id,
                    'expected amount/currency:',
                    expectedAmount,
                    expectedCurrency,
                    'received:',
                    response.data.amount,
                    paidCurrency
                )
                const updatedOrder = await transitionOrderStatus(order._id, ["verifying"], "payment_review")
                finalized = true
                return res.status(400).json({
                    success: false,
                    message: "Payment amount or currency does not match the order total. This order requires manual review.",
                    order: updatedOrder || order
                })
            }

            try {
                await applyOrderStockAndCoupon(order)
            } catch (error) {
                if (error.code === "INSUFFICIENT_STOCK") {
                    console.error(
                        '[ERROR] Payment succeeded but stock is unavailable for order',
                        tran_id,
                        error.message
                    )
                    await releaseOrderStockAndCoupon(order)
                    const updatedOrder = await transitionOrderStatus(order._id, ["verifying"], "refund_required")
                    finalized = true
                    if (updatedOrder) {
                        updatedOrder.stockAdjusted = false
                        updatedOrder.couponRedeemed = false
                    }
                    return res.status(409).json({
                        success: false,
                        message: "Payment succeeded, but stock is no longer available. A refund is required.",
                        order: updatedOrder || order
                    })
                }

                if (error.code === "COUPON_UNAVAILABLE") {
                    console.error(
                        '[ERROR] Payment succeeded but coupon redemption requires review for order',
                        tran_id,
                        error.message
                    )
                    const updatedOrder = await transitionOrderStatus(order._id, ["verifying"], "payment_review")
                    finalized = true
                    return res.status(409).json({
                        success: false,
                        message: "Payment succeeded, but coupon redemption requires manual review.",
                        order: updatedOrder || order
                    })
                }

                throw error
            }

            const updatedOrder = await transitionOrderStatus(order._id, ["verifying"], "paid", {
                paymentStatus: "paid",
                orderStatus: "confirmed"
            })
            finalized = true

            if (!updatedOrder) {
                const latestOrder = await Order.findById(order._id)
                if (latestOrder && PAID_LIKE_STATUSES.includes(normalizeOrderStatus(latestOrder.status))) {
                    return res.status(200).json({
                        success: true,
                        message: "Payment Paid",
                        order: latestOrder
                    })
                }
                console.error('[ERROR] Failed to finalize paid status for order', tran_id)
                return res.status(409).json({
                    success: false,
                    message: "Payment state changed while finalizing. Please refresh your order.",
                    order: latestOrder || order
                })
            }

            await Cart.deleteMany({ owner: updatedOrder.owner })
            queueOrderConfirmationEmail(updatedOrder.email, updatedOrder)

            return res.status(200).json({
                success: true,
                message: "Payment Paid",
                order: updatedOrder
            })
        }

        await transitionOrderStatus(order._id, ["verifying"], previousStatus || "pending")
        finalized = true

        return res.status(400).json({
            success: false,
            message: `Unhandled payment status: ${payStatus}`
        })
    } catch (error) {
        if (lockedOrderId && previousStatus && !finalized) {
            try {
                await transitionOrderStatus(lockedOrderId, ["verifying"], previousStatus)
            } catch (restoreError) {
                console.error('[ERROR] Failed to restore order status after verification error:', restoreError?.message || restoreError)
            }
        }

        console.error(
            "[ERROR] Payment verification failed:",
            error?.name,
            error?.message
        )

        if (error?.code === "PAYMENT_CONFIG_ERROR") {
            return res.status(500).json({
                success: false,
                message: error.message
            })
        }

        if (error?.code === "ECONNABORTED" || error?.code === "ERR_CANCELED" || error?.name === "CanceledError") {
            return res.status(504).json({
                success: false,
                message: "Payment gateway timed out. Please try again."
            })
        }

        if (error?.code === "GATEWAY_INVALID_RESPONSE") {
            return res.status(502).json({
                success: false,
                message: "Payment gateway returned an invalid response. Please try again."
            })
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error while verifying payment"
        })
    }
}

// reorder
const reOrderController = async (req, res) => {
    try {
        let { orderId } = req.body
        const owner = req.user && req.user._id ? req.user._id : null

        if (!owner) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            })
        }

        if (!orderId) {
            return res.status(400).json({
                success: false,
                message: "Order ID and owner are required"
            })
        }

        if (!mongoose.isValidObjectId(orderId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order id"
            })
        }

        let orderData = await Order.findOne({ _id: orderId, owner }).lean()

        if (!orderData) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            })
        }

        const orderLines = (orderData.products || []).map((item) => ({
            productId: getOrderProductId(item),
            quantity: getOrderLineQuantity(item) || 1,
            size: String(item?.size || "").trim(),
            color: String(item?.color || "").trim()
        }))

        let added = []
        let skipped = []

        const validLines = []
        for (const line of orderLines) {
            if (!line.productId || !mongoose.isValidObjectId(line.productId)) {
                skipped.push({
                    productId: line.productId,
                    quantity: line.quantity,
                    reason: "Product not found"
                })
                continue
            }
            validLines.push(line)
        }

        if (validLines.length > 0) {
            const productIds = [...new Set(validLines.map((line) => String(line.productId)))]

            const [products, existingCarts] = await Promise.all([
                Product.find({ _id: { $in: productIds } }).select("_id stock").lean(),
                Cart.find({ owner, productId: { $in: productIds } }).lean(),
            ])

            const productMap = new Map(products.map((product) => [String(product._id), product]))
            const bulkOps = []

            for (const line of validLines) {
                const existingProduct = productMap.get(String(line.productId))

                if (!existingProduct) {
                    skipped.push({
                        productId: line.productId,
                        quantity: line.quantity,
                        reason: "Product not found"
                    })
                    continue
                }

                const existingCart = existingCarts.find((cart) => {
                    if (String(cart.productId) !== String(line.productId)) return false
                    const cartSize = String(cart.size || "").trim().toLowerCase()
                    const cartColor = String(cart.color || "").trim().toLowerCase()
                    return cartSize === line.size.toLowerCase() && cartColor === line.color.toLowerCase()
                })
                const currentQuantity = existingCart ? Number(existingCart.quantity) || 0 : 0

                if (Number(existingProduct.stock) >= currentQuantity + line.quantity) {
                    if (existingCart) {
                        bulkOps.push({
                            updateOne: {
                                filter: { _id: existingCart._id, owner },
                                update: {
                                    $set: {
                                        quantity: currentQuantity + line.quantity,
                                        size: line.size,
                                        color: line.color
                                    }
                                }
                            }
                        })
                    } else {
                        bulkOps.push({
                            insertOne: {
                                document: {
                                    productId: existingProduct._id,
                                    quantity: line.quantity,
                                    size: line.size,
                                    color: line.color,
                                    owner
                                }
                            }
                        })
                    }

                    added.push({
                        productId: line.productId,
                        quantity: line.quantity
                    })
                } else {
                    skipped.push({
                        productId: line.productId,
                        quantity: line.quantity,
                        reason: "Insufficient stock"
                    })
                }
            }

            if (bulkOps.length > 0) {
                await Cart.bulkWrite(bulkOps)
            }
        }

        return res.status(200).json({
            success: true,
            message: "Reorder processed successfully",
            added,
            skipped
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: `server error: ${error.message}`
        })
    }
}

// retry payment
const retryPaymentController = async (req, res) => {
    let lockedOrder = null
    let acquiredStock = false
    let acquiredCoupon = false

    try {
        const { orderId } = req.params
        const owner = req.user && req.user._id ? req.user._id : null

        if (!owner) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            })
        }

        if (!orderId) {
            return res.status(400).json({
                success: false,
                message: "Order ID is required"
            })
        }

        if (!mongoose.isValidObjectId(orderId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order id"
            })
        }

        const existingOrder = await Order.findOne({ _id: orderId })

        if (!existingOrder) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            })
        }

        if (existingOrder.owner.toString() !== owner.toString()) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to retry this payment"
            })
        }

        const currentStatus = normalizeOrderStatus(existingOrder.status)

        if (currentStatus !== "failed" && currentStatus !== "pending") {
            return res.status(400).json({
                success: false,
                message: "Only failed or pending orders can be retried"
            })
        }

        const order = await Order.findOneAndUpdate(
            {
                _id: existingOrder._id,
                retryInProgress: { $ne: true },
                status: buildStatusFilter(["failed", "pending"])
            },
            {
                $set: { retryInProgress: true }
            },
            { new: true }
        )

        if (!order) {
            return res.status(409).json({
                success: false,
                message: "A payment retry is already in progress or the order status changed"
            })
        }

        lockedOrder = order

        const orderLines = (order.products || [])
            .map((item) => ({
                productId: getOrderProductId(item),
                quantity: getOrderLineQuantity(item)
            }))
            .filter((line) => line.productId && line.quantity > 0)

        const productIds = [...new Set(orderLines.map((line) => String(line.productId)))]

        const [products, existingCoupon] = await Promise.all([
            productIds.length > 0
                ? Product.find({ _id: { $in: productIds } }).select("_id title stock").lean()
                : Promise.resolve([]),
            order.coupon ? findCouponByCode(order.coupon) : Promise.resolve(null),
        ])

        const productMap = new Map(products.map((product) => [String(product._id), product]))
        const requiredByProduct = new Map()

        for (const line of orderLines) {
            const product = productMap.get(String(line.productId))

            if (!product) {
                await Order.updateOne({ _id: order._id }, { $set: { retryInProgress: false } })
                return res.status(400).json({
                    success: false,
                    message: "One or more products in this order are no longer available"
                })
            }

            requiredByProduct.set(
                String(line.productId),
                (requiredByProduct.get(String(line.productId)) || 0) + line.quantity
            )
        }

        if (!order.stockAdjusted) {
            for (const [productId, requiredQuantity] of requiredByProduct.entries()) {
                const product = productMap.get(productId)
                if (getAvailableStock(product) < requiredQuantity) {
                    await Order.updateOne({ _id: order._id }, { $set: { retryInProgress: false } })
                    return res.status(400).json({
                        success: false,
                        message: `Insufficient stock for ${product?.title || "product"}`
                    })
                }
            }
        }

        if (order.coupon) {
            if (!existingCoupon) {
                await Order.updateOne({ _id: order._id }, { $set: { retryInProgress: false } })
                return res.status(400).json({
                    success: false,
                    message: "Coupon is no longer valid"
                })
            }

            if (String(existingCoupon.status || "").toLowerCase() !== "active") {
                await Order.updateOne({ _id: order._id }, { $set: { retryInProgress: false } })
                return res.status(400).json({
                    success: false,
                    message: "Coupon is no longer valid"
                })
            }

            if (isCouponExpired(existingCoupon)) {
                await Order.updateOne({ _id: order._id }, { $set: { retryInProgress: false } })
                return res.status(400).json({
                    success: false,
                    message: "Coupon has expired"
                })
            }

            if (order.couponRedeemed) {
                const limit = getCouponUsageLimit(existingCoupon)
                if (limit !== null && getCouponUsageCount(existingCoupon) > limit) {
                    await Order.updateOne({ _id: order._id }, { $set: { retryInProgress: false } })
                    return res.status(400).json({
                        success: false,
                        message: "Coupon has reached its usage limit"
                    })
                }
            } else {
                if (isCouponUsageExhausted(existingCoupon)) {
                    await Order.updateOne({ _id: order._id }, { $set: { retryInProgress: false } })
                    return res.status(400).json({
                        success: false,
                        message: "Coupon has reached its usage limit"
                    })
                }

                const alreadyRedeemed = (existingCoupon.redeemCustomers || []).some(
                    (customerId) => String(customerId) === String(owner)
                )

                if (alreadyRedeemed) {
                    await Order.updateOne({ _id: order._id }, { $set: { retryInProgress: false } })
                    return res.status(400).json({
                        success: false,
                        message: "You have already used this coupon"
                    })
                }
            }
        }

        const hadStockReservation = Boolean(order.stockAdjusted)
        const hadCouponReservation = Boolean(order.couponRedeemed)

        if (!hadStockReservation) {
            try {
                acquiredStock = await reserveOrderStock(order)
            } catch (stockError) {
                await Order.updateOne({ _id: order._id }, { $set: { retryInProgress: false } })
                lockedOrder = null
                return res.status(400).json({
                    success: false,
                    message: stockError.code === "INSUFFICIENT_STOCK"
                        ? stockError.message
                        : "Unable to reserve stock for this order"
                })
            }
        }

        if (order.coupon && !hadCouponReservation) {
            try {
                acquiredCoupon = await reserveCouponForOrder(order)
            } catch (couponError) {
                if (acquiredStock) await releaseOrderStock(order)
                await Order.updateOne({ _id: order._id }, { $set: { retryInProgress: false } })
                lockedOrder = null
                return res.status(400).json({
                    success: false,
                    message: couponError.message || "Coupon is no longer valid"
                })
            }
        }

        const { desc, cus_name, cus_email, cus_add1, cus_add2, cus_city, cus_state, cus_postcode, cus_phone, paymentMethod } = req.body
        const tran_id = makeTranId()
        const customerFields = getOrderCustomerFields(req.body, order)
        const address = customerFields.shippingAddress

        const payload = makePaymentPayload({
            tran_id,
            total: Number(order.amount),
            desc: desc || order.desc,
            cus_name: cus_name || customerFields.fullName,
            cus_email: cus_email || customerFields.email || (req.user ? req.user.email : ""),
            cus_add1: cus_add1 || address.street,
            cus_add2: cus_add2 || address.apartment,
            cus_city: cus_city || address.city,
            cus_state: cus_state || address.city,
            cus_postcode: cus_postcode || address.postalCode,
            cus_phone: cus_phone || customerFields.phone
        })

        let data
        try {
            data = await requestAamarPay(payload)
        } catch (gatewayError) {
            if (acquiredCoupon) await releaseOrderCoupon(order)
            if (acquiredStock) await releaseOrderStock(order)
            acquiredCoupon = false
            acquiredStock = false
            await Order.updateOne({ _id: order._id }, { $set: { retryInProgress: false } })
            lockedOrder = null
            throw gatewayError
        }

        const paymentUrl = typeof data?.payment_url === "string" ? data.payment_url.trim() : ""

        if (String(data?.result) !== "true" || !paymentUrl) {
            if (acquiredCoupon) await releaseOrderCoupon(order)
            if (acquiredStock) await releaseOrderStock(order)
            acquiredCoupon = false
            acquiredStock = false
            await Order.updateOne({ _id: order._id }, { $set: { retryInProgress: false } })
            lockedOrder = null
            return res.status(400).json({
                success: false,
                message: "Payment initiation rejected by gateway",
                details: data,
            })
        }

        const retryUpdate = {
            tran_id,
            status: "pending",
            retryInProgress: false,
            paymentMethod: paymentMethod || order.paymentMethod,
            fullName: customerFields.fullName || order.fullName,
            email: customerFields.email || order.email,
            phone: customerFields.phone || order.phone,
            shippingAddress: address,
        }
        if (desc) retryUpdate.desc = desc

        const updatedOrder = await Order.findOneAndUpdate(
            {
                _id: order._id,
                retryInProgress: true,
                status: buildStatusFilter(["failed", "pending"])
            },
            {
                $set: retryUpdate
            },
            { new: true }
        )

        if (!updatedOrder) {
            if (acquiredCoupon) await releaseOrderCoupon(order)
            if (acquiredStock) await releaseOrderStock(order)
            acquiredCoupon = false
            acquiredStock = false
            await Order.updateOne({ _id: order._id }, { $set: { retryInProgress: false } })
            lockedOrder = null
            return res.status(409).json({
                success: false,
                message: "Order status changed while initiating payment retry. Please refresh and try again."
            })
        }

        acquiredCoupon = false
        acquiredStock = false
        lockedOrder = null

        return res.status(200).json({
            success: true,
            message: "Payment retry initiated successfully",
            payment_url: paymentUrl,
            order: updatedOrder,
            data,
        })
    } catch (error) {
        if (lockedOrder) {
            try {
                if (acquiredCoupon) await releaseOrderCoupon(lockedOrder)
                if (acquiredStock) await releaseOrderStock(lockedOrder)
                acquiredCoupon = false
                acquiredStock = false
                await Order.updateOne({ _id: lockedOrder._id }, { $set: { retryInProgress: false } })
            } catch (unlockError) {
                console.error('[ERROR] Failed to clear retry lock:', unlockError?.message || unlockError)
            }
        }

        console.error(
            "[ERROR] Payment retry failed:",
            error?.name,
            error?.message
        )

        return handlePaymentGatewayError(res, error, "Internal server error while retrying payment")
    }
}

// simulated / sandbox demo gateway completion
const demoPaymentController = async (req, res) => {
    try {
        if (!isDemoPaymentEnabled()) {
            return res.status(400).json({
                success: false,
                message: "Demo payment mode is currently disabled."
            })
        }

        const owner = req.user && req.user._id ? req.user._id : null
        const { tranId } = req.params
        const outcome = String(req.body && req.body.outcome || "").trim().toLowerCase()

        if (!owner) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            })
        }

        if (!tranId || !["success", "fail"].includes(outcome)) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid demo transaction and outcome."
            })
        }

        const order = await Order.findOne({ tran_id: tranId })

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            })
        }

        if (String(order.owner) !== String(owner)) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to complete this demo payment"
            })
        }

        if (normalizePaymentMethodKey(order.paymentMethod) !== "demo" || !order.demoPayment) {
            return res.status(400).json({
                success: false,
                message: "This order is not a demo gateway payment."
            })
        }

        const currentStatus = normalizeOrderStatus(order.status)

        if (outcome === "fail") {
            if (currentStatus === "failed") {
                return res.status(200).json({
                    success: false,
                    message: "Demo payment declined by gateway.",
                    order
                })
            }

            if (PAID_LIKE_STATUSES.includes(currentStatus)) {
                return res.status(409).json({
                    success: false,
                    message: "This demo order has already been paid.",
                    order
                })
            }

            await releaseOrderStockAndCoupon(order)
            const updatedOrder = await transitionOrderStatus(
                order._id,
                ["pending"],
                "failed",
                {
                    paymentStatus: "failed",
                    orderStatus: "failed"
                }
            )

            return res.status(200).json({
                success: false,
                message: "Demo payment declined by gateway. You can retry the simulation.",
                order: updatedOrder || order
            })
        }

        if (PAID_LIKE_STATUSES.includes(currentStatus)) {
            return res.status(200).json({
                success: true,
                message: "Payment Paid",
                order
            })
        }

        if (!["pending", "failed"].includes(currentStatus)) {
            return res.status(409).json({
                success: false,
                message: "This demo order can no longer be paid.",
                order
            })
        }

        try {
            await applyOrderStockAndCoupon(order)
        } catch (error) {
            if (error && (error.code === "INSUFFICIENT_STOCK" || error.code === "COUPON_UNAVAILABLE")) {
                await releaseOrderStockAndCoupon(order)
                const failedOrder = await transitionOrderStatus(
                    order._id,
                    ["pending", "failed"],
                    "failed",
                    {
                        paymentStatus: "failed",
                        orderStatus: "failed"
                    }
                )
                return res.status(409).json({
                    success: false,
                    message: error.message || "Unable to complete demo payment.",
                    order: failedOrder || order
                })
            }
            throw error
        }

        const updatedOrder = await transitionOrderStatus(
            order._id,
            ["pending", "failed"],
            "paid",
            {
                paymentStatus: "paid",
                orderStatus: "confirmed"
            }
        )

        if (!updatedOrder) {
            const latestOrder = await Order.findById(order._id)
            if (latestOrder && PAID_LIKE_STATUSES.includes(normalizeOrderStatus(latestOrder.status))) {
                return res.status(200).json({
                    success: true,
                    message: "Payment Paid",
                    order: latestOrder
                })
            }
            return res.status(409).json({
                success: false,
                message: "Order status changed while completing demo payment.",
                order: latestOrder || order
            })
        }

        await Cart.deleteMany({ owner: updatedOrder.owner })
        queueOrderConfirmationEmail(updatedOrder.email, updatedOrder)

        return res.status(200).json({
            success: true,
            message: "Payment Paid",
            order: updatedOrder
        })
    } catch (error) {
        console.error(
            "[ERROR] Demo payment completion failed:",
            error && error.name,
            error && error.message
        )
        return res.status(500).json({
            success: false,
            message: "Internal server error while completing demo payment"
        })
    }
}

module.exports = {
    paymentController,
    paymentVerifyController,
    reOrderController,
    retryPaymentController,
    demoPaymentController
}
