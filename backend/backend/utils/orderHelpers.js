const mongoose = require('mongoose')
const Product = require('../models/productSchema')
const Coupon = require('../models/couponSchema')

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const findCouponByCode = (code) => {
    const normalizedCode = String(code || "").trim()
    return Coupon.findOne({
        code: new RegExp(`^${escapeRegex(normalizedCode)}$`, "i")
    }).lean()
}

const getOrderProductId = (item) => {
    if (!item) return null
    const value = item.productId
    if (!value) return null
    if (value instanceof mongoose.Types.ObjectId) return value.toString()
    if (typeof value === "object") {
        if (value._bsontype === "ObjectId") return value.toString()
        return value._id || value.id || null
    }
    return value
}

const getOrderLineQuantity = (item) => {
    const quantity = Number(item?.quantity)
    return Number.isFinite(quantity) && quantity > 0 ? quantity : 0
}

const getOrderLines = (order) =>
    (order?.products || [])
        .map((item) => ({
            productId: getOrderProductId(item),
            quantity: getOrderLineQuantity(item)
        }))
        .filter((line) => line.productId && line.quantity > 0 && mongoose.isValidObjectId(line.productId))

const decrementStockForOrder = async (order) => {
    const lines = getOrderLines(order)

    if (lines.length === 0) return

    const results = await Promise.all(
        lines.map(async (line) => {
            const result = await Product.updateOne(
                { _id: line.productId, stock: { $gte: line.quantity } },
                { $inc: { stock: -line.quantity } }
            )

            return {
                ...line,
                modified: result.modifiedCount > 0
            }
        })
    )

    const failed = results.find((line) => !line.modified)

    if (failed) {
        await Promise.all(
            results
                .filter((line) => line.modified)
                .map((line) =>
                    Product.updateOne(
                        { _id: line.productId },
                        { $inc: { stock: line.quantity } }
                    )
                )
        )

        const error = new Error(`Insufficient stock for product ${failed.productId}`)
        error.code = "INSUFFICIENT_STOCK"
        throw error
    }
}

const restoreStockForOrder = async (order) => {
    const lines = getOrderLines(order)

    if (lines.length === 0) return

    await Product.bulkWrite(
        lines.map((line) => ({
            updateOne: {
                filter: { _id: line.productId },
                update: { $inc: { stock: line.quantity } }
            }
        }))
    )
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
