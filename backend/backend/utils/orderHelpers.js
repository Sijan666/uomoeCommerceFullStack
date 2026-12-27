const Product = require('../models/productSchema')
const Coupon = require('../models/couponSchema')

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const findCouponByCode = (code) => {
    const normalizedCode = String(code || "").trim()
    return Coupon.findOne({
        code: new RegExp(`^${escapeRegex(normalizedCode)}$`, "i")
    })
}

const getOrderProductId = (item) => {
    if (!item) return null
    const value = item.productId
    if (!value) return null
    if (typeof value === "object") return value._id || value.id || null
    return value
}

const getOrderLineQuantity = (item) => {
    const quantity = Number(item?.quantity)
    return Number.isFinite(quantity) && quantity > 0 ? quantity : 0
}

const decrementStockForOrder = async (order) => {
    const adjustedLines = []

    try {
        for (const item of order.products || []) {
            const productId = getOrderProductId(item)
            const quantity = getOrderLineQuantity(item)

            if (!productId || quantity <= 0) continue

            const result = await Product.updateOne(
                { _id: productId, stock: { $gte: quantity } },
                { $inc: { stock: -quantity } }
            )

            if (result.modifiedCount === 0) {
                const error = new Error(`Insufficient stock for product ${productId}`)
                error.code = "INSUFFICIENT_STOCK"
                throw error
            }

            adjustedLines.push({ productId, quantity })
        }
    } catch (error) {
        for (const line of adjustedLines) {
            await Product.updateOne(
                { _id: line.productId },
                { $inc: { stock: line.quantity } }
            )
        }
        throw error
    }
}

const restoreStockForOrder = async (order) => {
    for (const item of order.products || []) {
        const productId = getOrderProductId(item)
        const quantity = getOrderLineQuantity(item)

        if (!productId || quantity <= 0) continue

        await Product.updateOne(
            { _id: productId },
            { $inc: { stock: quantity } }
        )
    }
}

const applyOrderStockAndCoupon = async (order) => {
    if (!order.stockAdjusted) {
        await decrementStockForOrder(order)
        order.stockAdjusted = true
    }

    if (order.coupon && !order.couponRedeemed) {
        const coupon = await findCouponByCode(order.coupon)

        if (coupon) {
            await Coupon.updateOne(
                { _id: coupon._id },
                { $addToSet: { redeemCustomers: order.owner } }
            )
            order.couponRedeemed = true
        }
    }
}

const releaseOrderStockAndCoupon = async (order) => {
    if (order.stockAdjusted) {
        await restoreStockForOrder(order)
        order.stockAdjusted = false
    }

    if (order.couponRedeemed && order.coupon) {
        const coupon = await findCouponByCode(order.coupon)
        if (coupon) {
            await Coupon.updateOne(
                { _id: coupon._id },
                { $pull: { redeemCustomers: order.owner } }
            )
        }
        order.couponRedeemed = false
    }
}

module.exports = {
    getOrderProductId,
    getOrderLineQuantity,
    decrementStockForOrder,
    restoreStockForOrder,
    applyOrderStockAndCoupon,
    releaseOrderStockAndCoupon
}
