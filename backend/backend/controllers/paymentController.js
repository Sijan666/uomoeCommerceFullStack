const axios = require('axios')
let Cart = require('../models/cartSchema')
let Coupon = require('../models/couponSchema')
let Order = require('../models/orderSchema')
let Product = require('../models/productSchema')
let makePaymentPayload = require('../utils/paymentPayload')
const { getEffectivePrice, getCartSummary, roundMoney } = require('../utils/cartPricing')
const {
    getOrderProductId,
    getOrderLineQuantity,
    applyOrderStockAndCoupon,
    releaseOrderStockAndCoupon
} = require('../utils/orderHelpers')

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const findCouponByCode = (code) => {
    const normalizedCode = String(code || "").trim().toUpperCase()
    return Coupon.findOne({
        code: new RegExp(`^${escapeRegex(normalizedCode)}$`, "i")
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

// create payment
const paymentController = async (req, res) => {
    try {
        let { desc, cus_name, cus_email, cus_add1, cus_add2, cus_city, cus_state, cus_postcode, cus_phone, coupon, paymentMethod } = req.body
        let owner = req.user ? req.user._id : req.body.owner

        if (!desc || !cus_name || !cus_email || !cus_add1 || !cus_city || !cus_state || !cus_postcode || !cus_phone || !owner) {
            return res.status(400).json({
                success: false,
                message: "Please fill all the required fields"
            })
        }

        let findCart = await Cart.find({ owner }).populate('productId').lean()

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

            if (Number(product.stock) < quantity) {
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
        let appliedCoupon = null
        const normalizedCoupon = coupon ? String(coupon).trim().toUpperCase() : ""

        if (normalizedCoupon) {
            appliedCoupon = await findCouponByCode(normalizedCoupon)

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

        const response = await fetch("https://sandbox.aamarpay.com/jsonpost.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
        })

        if (!response.ok) {
            const errorText = await response.text()
            throw new Error(`aamarPay HTTP ${response.status}: ${errorText}`)
        }

        const data = await response.json()

        if (data.result !== "true" && !data.payment_url) {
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
            payment_url: data.payment_url,
            order: saveOrder,
            data,
        })
    } catch (error) {
        console.error("aamarPay error:", error.message)

        return res.status(500).json({
            success: false,
            message: "Internal server error while initiating payment",
            error: error.message,
        })
    }
}

// verify payment
const paymentVerifyController = async (req, res) => {
    try {
        let { tran_id } = req.params
        let owner = req.user ? req.user._id : req.params.owner

        if (!tran_id || !owner) {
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

        let store_id = process.env.AAMARPAY_STORE_ID || "aamarpaytest"
        let signature_key = process.env.AAMARPAY_SIGNATURE_KEY || "dbb74894e82415a2f7ff0ec3a97e4183"

        // check transaction status
        const response = await axios.get(
            `https://sandbox.aamarpay.com/api/v1/trxcheck/request.php?request_id=${tran_id}&store_id=${store_id}&signature_key=${signature_key}&type=json`,
            {
                headers: {
                    "Content-Type": "application/json",
                },
            }
        )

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
        return res.status(500).json({
            success: false,
            message: `server error: ${error.message}`
        })
    }
}

// reorder
const reOrderController = async (req, res) => {
    try {
        let { orderId } = req.body
        let owner = req.user ? req.user._id : req.body.owner

        if (!orderId || !owner) {
            return res.status(400).json({
                success: false,
                message: "Order ID and owner are required"
            })
        }

        let orderData = await Order.findOne({ _id: orderId, owner })

        if (!orderData) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            })
        }

        let added = []
        let skipped = []

        for (const item of orderData.products) {
            const productId = getOrderProductId(item)
            const quantity = getOrderLineQuantity(item) || 1

            if (!productId) {
                skipped.push({
                    productId,
                    quantity,
                    reason: "Product not found"
                })
                continue
            }

            const existingProduct = await Product.findOne({ _id: productId })

            if (!existingProduct) {
                skipped.push({
                    productId,
                    quantity,
                    reason: "Product not found"
                })
                continue
            }

            const existingCart = await Cart.findOne({ productId, owner })
            const currentQuantity = existingCart ? existingCart.quantity : 0

            if (existingProduct.stock >= currentQuantity + quantity) {
                if (existingCart) {
                    existingCart.quantity = existingCart.quantity + quantity
                    await existingCart.save()
                } else {
                    await new Cart({
                        productId,
                        quantity,
                        owner
                    }).save()
                }

                added.push({
                    productId,
                    quantity
                })
            } else {
                skipped.push({
                    productId,
                    quantity,
                    reason: "Insufficient stock"
                })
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
        const owner = req.user._id

        if (!orderId) {
            return res.status(400).json({
                success: false,
                message: "Order ID is required"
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

        for (const item of order.products || []) {
            const productId = getOrderProductId(item)
            const quantity = getOrderLineQuantity(item)

            if (!productId || quantity <= 0) continue

            const product = await Product.findById(productId)

            if (!product) {
                return res.status(400).json({
                    success: false,
                    message: "One or more products in this order are no longer available"
                })
            }

            if (Number(product.stock) < quantity) {
                return res.status(400).json({
                    success: false,
                    message: `Insufficient stock for ${product.title}`
                })
            }
        }

        if (order.coupon) {
            const existingCoupon = await findCouponByCode(order.coupon)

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

        const response = await fetch("https://sandbox.aamarpay.com/jsonpost.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
        })

        if (!response.ok) {
            const errorText = await response.text()
            throw new Error(`aamarPay HTTP ${response.status}: ${errorText}`)
        }

        const data = await response.json()

        if (data.result !== "true" && !data.payment_url) {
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
            payment_url: data.payment_url,
            order,
            data,
        })
    } catch (error) {
        console.error("aamarPay retry error:", error.message)

        return res.status(500).json({
            success: false,
            message: "Internal server error while retrying payment",
            error: error.message,
        })
    }
}

module.exports = { paymentController, paymentVerifyController, reOrderController, retryPaymentController }
