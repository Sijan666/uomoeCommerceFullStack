const mongoose = require('mongoose')
const Order = require('../models/orderSchema')
const Product = require('../models/productSchema')
const Coupon = require('../models/couponSchema')

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const normalizeOrderStatus = (status) => String(status || "").trim().toLowerCase()

const buildStatusFilter = (statuses) => {
    const list = Array.isArray(statuses) ? statuses : [statuses]
    const patterns = [...new Set(
        list
            .map((status) => String(status || "").trim())
            .filter(Boolean)
            .map((status) => escapeRegex(status))
    )]

    if (patterns.length === 0) {
        return { $in: [] }
    }

    return {
        $in: patterns.map((pattern) => new RegExp(`^${pattern}$`, "i"))
    }
}

const transitionOrderStatus = async (orderId, fromStatuses, toStatus, extraSet = {}) => {
    if (!orderId || !mongoose.isValidObjectId(orderId)) return null

    return Order.findOneAndUpdate(
        {
            _id: orderId,
            status: buildStatusFilter(fromStatuses)
        },
        {
            $set: {
                status: normalizeOrderStatus(toStatus),
                ...extraSet
            }
        },
        { new: true }
    )
}

const findCouponByCode = (code) => {
    const normalizedCode = String(code || "").trim().toUpperCase()
    if (!normalizedCode) return Promise.resolve(null)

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

    const modifiedLines = []

    try {
        for (const line of lines) {
            const updatedProduct = await Product.findOneAndUpdate(
                {
                    _id: line.productId,
                    stock: { $gte: line.quantity }
                },
                {
                    $inc: { stock: -line.quantity }
                },
                { new: true }
            ).lean()

            if (!updatedProduct) {
                const error = new Error(`Insufficient stock for product ${line.productId}`)
                error.code = "INSUFFICIENT_STOCK"
                throw error
            }

            modifiedLines.push(line)
        }
    } catch (error) {
        if (modifiedLines.length > 0) {
            await Product.bulkWrite(
                modifiedLines.map((line) => ({
                    updateOne: {
                        filter: { _id: line.productId },
                        update: { $inc: { stock: line.quantity } }
                    }
                }))
            )
        }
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

const reserveOrderStock = async (order) => {
    if (!order || !order._id) {
        const error = new Error("Order is required to reserve stock")
        error.code = "ORDER_REQUIRED"
        throw error
    }

    const claimedOrder = await Order.findOneAndUpdate(
        {
            _id: order._id,
            stockAdjusted: { $ne: true }
        },
        {
            $set: { stockAdjusted: true }
        },
        { new: true }
    )

    if (!claimedOrder) {
        order.stockAdjusted = true
        return false
    }

    try {
        await decrementStockForOrder(order)
        order.stockAdjusted = true
        return true
    } catch (error) {
        await Order.updateOne(
            { _id: order._id, stockAdjusted: true },
            { $set: { stockAdjusted: false } }
        )
        order.stockAdjusted = false
        throw error
    }
}

const releaseOrderStock = async (order) => {
    if (!order || !order._id) return false

    const releasedOrder = await Order.findOneAndUpdate(
        {
            _id: order._id,
            stockAdjusted: true
        },
        {
            $set: { stockAdjusted: false }
        },
        { new: true }
    )

    if (!releasedOrder) {
        order.stockAdjusted = false
        return false
    }

    await restoreStockForOrder(releasedOrder)
    order.stockAdjusted = false
    return true
}

const reserveCouponForOrder = async (order) => {
    if (!order || !order._id) return false
    if (!order.coupon) {
        order.couponRedeemed = false
        return false
    }

    const claimedOrder = await Order.findOneAndUpdate(
        {
            _id: order._id,
            couponRedeemed: { $ne: true }
        },
        {
            $set: { couponRedeemed: true }
        },
        { new: true }
    )

    if (!claimedOrder) {
        order.couponRedeemed = true
        return false
    }

    const failReservation = async (message) => {
        await Order.updateOne(
            { _id: order._id, couponRedeemed: true },
            { $set: { couponRedeemed: false } }
        )
        order.couponRedeemed = false
        const error = new Error(message)
        error.code = "COUPON_UNAVAILABLE"
        throw error
    }

    const coupon = await findCouponByCode(order.coupon)

    if (!coupon) {
        return failReservation("Coupon is no longer valid")
    }

    const now = new Date()
    const expiryExpression = (fieldName) => ({
        $or: [
            { $eq: [{ $ifNull: [`$${fieldName}`, null] }, null] },
            { $gt: [`$${fieldName}`, now] }
        ]
    })
    const usageAvailableExpression = {
        $or: [
            { $eq: [{ $ifNull: ["$usageLimit", null] }, null] },
            { $lt: [{ $ifNull: ["$usageCount", 0] }, "$usageLimit"] }
        ]
    }

    const updatedCoupon = await Coupon.findOneAndUpdate(
        {
            _id: coupon._id,
            status: /^active$/i,
            redeemCustomers: { $ne: order.owner },
            $expr: {
                $and: [
                    expiryExpression("expiryDate"),
                    expiryExpression("expiresAt"),
                    usageAvailableExpression
                ]
            }
        },
        {
            $addToSet: { redeemCustomers: order.owner },
            $inc: { usageCount: 1 }
        },
        { new: true }
    )

    if (!updatedCoupon) {
        return failReservation("Coupon is no longer valid or has reached its usage limit")
    }

    order.couponRedeemed = true
    return true
}

const releaseOrderCoupon = async (order) => {
    if (!order || !order._id) return false
    if (!order.coupon) {
        order.couponRedeemed = false
        return false
    }

    const releasedOrder = await Order.findOneAndUpdate(
        {
            _id: order._id,
            couponRedeemed: true
        },
        {
            $set: { couponRedeemed: false }
        },
        { new: true }
    )

    if (!releasedOrder) {
        order.couponRedeemed = false
        return false
    }

    const coupon = await findCouponByCode(releasedOrder.coupon || order.coupon)

    if (coupon) {
        await Coupon.updateOne(
            { _id: coupon._id },
            { $pull: { redeemCustomers: releasedOrder.owner } }
        )
        await Coupon.updateOne(
            { _id: coupon._id, usageCount: { $gt: 0 } },
            { $inc: { usageCount: -1 } }
        )
    }

    order.couponRedeemed = false
    return true
}

const applyOrderStockAndCoupon = async (order) => {
    const stockAcquired = await reserveOrderStock(order)

    if (order.coupon && !order.couponRedeemed) {
        try {
            await reserveCouponForOrder(order)
        } catch (error) {
            if (stockAcquired) {
                await releaseOrderStock(order)
            }
            throw error
        }
    }
}

const releaseOrderStockAndCoupon = async (order) => {
    await releaseOrderStock(order)
    await releaseOrderCoupon(order)
}

module.exports = {
    normalizeOrderStatus,
    buildStatusFilter,
    transitionOrderStatus,
    findCouponByCode,
    getOrderProductId,
    getOrderLineQuantity,
    getOrderLines,
    decrementStockForOrder,
    restoreStockForOrder,
    reserveOrderStock,
    releaseOrderStock,
    reserveCouponForOrder,
    releaseOrderCoupon,
    applyOrderStockAndCoupon,
    releaseOrderStockAndCoupon
}
