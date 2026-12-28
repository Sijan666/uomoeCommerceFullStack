const axios = require('axios')
const mongoose = require('mongoose')
let Cart = require('../models/cartSchema')
let Coupon = require('../models/couponSchema')
let Order = require('../models/orderSchema')
let Product = require('../models/productSchema')
let makePaymentPayload = require('../utils/paymentPayload')
const { requirePaymentConfig } = require('../utils/paymentPayload')
const { getEffectivePrice, getCartSummary, roundMoney } = require('../utils/cartPricing')
const {
    getOrderProductId,
    getOrderLineQuantity,
    applyOrderStockAndCoupon,
    releaseOrderStockAndCoupon
} = require('../utils/orderHelpers')

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const AAMARPAY_TIMEOUT_MS = 15000
const AAMARPAY_POST_URL = "https://sandbox.aamarpay.com/jsonpost.php"
const AAMARPAY_VERIFY_URL = "https://sandbox.aamarpay.com/api/v1/trxcheck/request.php"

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

const validateGatewayUrl = (rawUrl) => {
    try {
        const parsedUrl = new URL(rawUrl)
        if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
            throw new Error("Unsupported protocol")
        }
        return parsedUrl.toString()
    } catch (error) {
        const urlError = new Error("Invalid AamarPay gateway URL configuration")
        urlError.code = "PAYMENT_CONFIG_ERROR"
        throw urlError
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
    const gatewayUrl = validateGatewayUrl(AAMARPAY_POST_URL)
    const response = await fetchWithTimeout(gatewayUrl, {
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

const findCouponByCode = (code) => {
    const normalizedCode = String(code || "").trim().toUpperCase()
    return Coupon.findOne({
        code: new RegExp(`^${escapeRegex(normalizedCode)}$`, "i")
    }).lean()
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

// create payment
const paymentController = async (req, res) => {
    try {
        let { desc, cus_name, cus_email, cus_add1, cus_add2, cus_city, cus_state, cus_postcode, cus_phone, coupon, paymentMethod } = req.body
        const owner = req.user ? req.user._id : null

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

        const normalizedCoupon = coupon ? String(coupon).trim().toUpperCase() : ""

        const [findCart, appliedCoupon] = await Promise.all([
            Cart.find({ owner }).populate('productId').lean(),
            normalizedCoupon ? findCouponByCode(normalizedCoupon) : Promise.resolve(null),
        ])

        if (!findCart || findCart.length == 0) {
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
        const shippingCost = roundMoney(Math.max(0, Number(req.body.shippingCost) || 0))
        const tax = roundMoney(Math.max(0, Number(req.body.tax) || 0))

        let discount = 0

        if (normalizedCoupon) {
            if (!appliedCoupon) {
                return res.status(404).json({
                    success: false,
                    message: "Invalid coupon code"
                })
            }

            if (appliedCoupon.status !== "active") {
                return res.status(400).json({
                    success: false,
                    message: "Coupon is inactive"
                })
            }

            const alreadyRedeemed = (appliedCoupon.redeemCustomers || []).some(
                (customerId) => String(customerId) === String(owner)
            )

            if (alreadyRedeemed) {
                return res.status(400).json({
                    success: false,
                    message: "You have already used this coupon"
                })
            }

            if (subtotal < appliedCoupon.minimumAmount) {
                return res.status(400).json({
                    success: false,
                    message: `Please add at least ${appliedCoupon.minimumAmount} taka to use this coupon.`
                })
            }

            discount = appliedCoupon.couponType === "percent"
                ? (subtotal * appliedCoupon.couponAmount) / 100
                : appliedCoupon.couponAmount

            discount = roundMoney(Math.min(discount, subtotal))
        }

        const total = roundMoney(Math.max(0, subtotal - discount + shippingCost + tax))
        const tran_id = `eco_${Date.now()}`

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

        const data = await requestAamarPay(payload)
        const paymentUrl = typeof data?.payment_url === "string" ? data.payment_url.trim() : ""

        if (String(data?.result) !== "true" || !paymentUrl) {
            return res.status(400).json({
                success: false,
                message: "Payment initiation rejected by gateway",
                details: data,
            })
        }

        const customerFields = getOrderCustomerFields(req.body)
        const orderProducts = findCart.map((item) => {
            const product = item.productId
            const mainImage = (product.images || []).find((image) => image.isMain) || (product.images || [])[0]

            return {
                productId: product._id,
                title: product.title,
                slug: product.slug,
                image: mainImage?.url || "",
                price: getEffectivePrice(product),
                quantity: Number(item.quantity) || 1,
                owner: product.owner
            }
        })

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
            paymentMethod: paymentMethod || "Credit / Debit Card",
            fullName: customerFields.fullName,
            email: customerFields.email,
            phone: customerFields.phone,
            shippingAddress: customerFields.shippingAddress,
            products: orderProducts,
            status: "pending"
        })

        await saveOrder.save()

        return res.status(200).json({
            success: true,
            payment_url: paymentUrl,
            order: saveOrder,
            data,
        })
    } catch (error) {
        console.error(
            "[ERROR] Payment initiation failed:",
            error?.name,
            error?.message,
            error?.stack
        )

        return handlePaymentGatewayError(res, error, "Internal server error while initiating payment")
    }
}

// verify payment
const paymentVerifyController = async (req, res) => {
    try {
        let { tran_id } = req.params
        const owner = req.user ? req.user._id : null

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

        if (String(existingOrder.status).toLowerCase() === "paid") {
            return res.status(200).json({
                success: true,
                message: "Payment Paid",
                order: existingOrder
            })
        }

        const { storeId, signatureKey } = requirePaymentConfig()
        const verifyUrl = new URL(validateGatewayUrl(AAMARPAY_VERIFY_URL))
        verifyUrl.searchParams.set("request_id", tran_id)
        verifyUrl.searchParams.set("store_id", storeId)
        verifyUrl.searchParams.set("signature_key", signatureKey)
        verifyUrl.searchParams.set("type", "json")

        // check transaction status
        const response = await axios.get(verifyUrl.toString(), {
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

        // update order status if failed
        if (payStatus == "Failed") {
            await releaseOrderStockAndCoupon(existingOrder)
            existingOrder.status = "failed"
            await existingOrder.save()

            return res.status(400).json({
                success: false,
                message: "Payment failed",
                order: existingOrder
            })
        }

        // update order status, adjust stock, redeem coupon and clear cart if successful
        if (payStatus == "Successful") {
            try {
                await applyOrderStockAndCoupon(existingOrder)
            } catch (error) {
                if (error.code === "INSUFFICIENT_STOCK") {
                    await releaseOrderStockAndCoupon(existingOrder)
                    existingOrder.status = "failed"
                    await existingOrder.save()

                    return res.status(400).json({
                        success: false,
                        message: error.message,
                        order: existingOrder
                    })
                }
                throw error
            }

            existingOrder.status = "paid"
            await existingOrder.save()

            await Cart.deleteMany({ owner: existingOrder.owner })

            return res.status(200).json({
                success: true,
                message: "Payment Paid",
                order: existingOrder
            })
        }

        return res.status(400).json({
            success: false,
            message: `Unhandled payment status: ${payStatus}`
        })
    } catch (error) {
        console.error(
            "[ERROR] Payment verification failed:",
            error?.name,
            error?.message,
            error?.stack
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
        const owner = req.user ? req.user._id : null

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
            quantity: getOrderLineQuantity(item) || 1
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
            const cartMap = new Map(existingCarts.map((cart) => [String(cart.productId), cart]))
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

                const existingCart = cartMap.get(String(line.productId))
                const currentQuantity = existingCart ? Number(existingCart.quantity) || 0 : 0

                if (Number(existingProduct.stock) >= currentQuantity + line.quantity) {
                    if (existingCart) {
                        bulkOps.push({
                            updateOne: {
                                filter: { _id: existingCart._id, owner },
                                update: { $set: { quantity: currentQuantity + line.quantity } }
                            }
                        })
                    } else {
                        bulkOps.push({
                            insertOne: {
                                document: {
                                    productId: existingProduct._id,
                                    quantity: line.quantity,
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
    try {
        const { orderId } = req.params
        const owner = req.user ? req.user._id : null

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

        let order = await Order.findOne({ _id: orderId })

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            })
        }

        if (order.owner.toString() !== owner.toString()) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to retry this payment"
            })
        }

        const currentStatus = String(order.status).toLowerCase()

        if (currentStatus !== "failed" && currentStatus !== "pending") {
            return res.status(400).json({
                success: false,
                message: "Only failed or pending orders can be retried"
            })
        }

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

        for (const line of orderLines) {
            const product = productMap.get(String(line.productId))

            if (!product) {
                return res.status(400).json({
                    success: false,
                    message: "One or more products in this order are no longer available"
                })
            }

            if (getAvailableStock(product) < line.quantity) {
                return res.status(400).json({
                    success: false,
                    message: `Insufficient stock for ${product.title}`
                })
            }
        }

        if (order.coupon) {
            if (!existingCoupon || existingCoupon.status !== "active") {
                return res.status(400).json({
                    success: false,
                    message: "Coupon is no longer valid"
                })
            }

            const alreadyRedeemed = (existingCoupon.redeemCustomers || []).some(
                (customerId) => String(customerId) === String(owner)
            )

            if (alreadyRedeemed && !order.couponRedeemed) {
                return res.status(400).json({
                    success: false,
                    message: "You have already used this coupon"
                })
            }
        }

        const { desc, cus_name, cus_email, cus_add1, cus_add2, cus_city, cus_state, cus_postcode, cus_phone, paymentMethod } = req.body
        const tran_id = `eco_${Date.now()}`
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

        const data = await requestAamarPay(payload)
        const paymentUrl = typeof data?.payment_url === "string" ? data.payment_url.trim() : ""

        if (String(data?.result) !== "true" || !paymentUrl) {
            return res.status(400).json({
                success: false,
                message: "Payment initiation rejected by gateway",
                details: data,
            })
        }

        order.tran_id = tran_id
        order.status = "pending"
        order.paymentMethod = paymentMethod || order.paymentMethod
        order.fullName = customerFields.fullName || order.fullName
        order.email = customerFields.email || order.email
        order.phone = customerFields.phone || order.phone
        order.shippingAddress = address
        if (desc) order.desc = desc
        await order.save()

        return res.status(200).json({
            success: true,
            message: "Payment retry initiated successfully",
            payment_url: paymentUrl,
            order,
            data,
        })
    } catch (error) {
        console.error(
            "[ERROR] Payment retry failed:",
            error?.name,
            error?.message,
            error?.stack
        )

        return handlePaymentGatewayError(res, error, "Internal server error while retrying payment")
    }
}

module.exports = { paymentController, paymentVerifyController, reOrderController, retryPaymentController }
