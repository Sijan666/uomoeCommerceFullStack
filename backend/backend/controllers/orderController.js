const mongoose = require('mongoose')
const Order = require('../models/orderSchema')
const User = require('../models/userSchema')
const {
    applyOrderStockAndCoupon,
    releaseOrderStockAndCoupon,
    normalizeOrderStatus,
    transitionOrderStatus
} = require('../utils/orderHelpers')
const { parsePagination, buildPaginationMeta } = require('../utils/pagination')

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const ALLOWED_ORDER_STATUSES = [
    "pending",
    "paid",
    "processing",
    "shipped",
    "delivered",
    "cancelled",
    "failed",
    "refund_required",
    "payment_review"
]

const CANCELLABLE_ORDER_STATUSES = ["pending", "failed", "paid", "processing"]

// user: list own orders
const getUserOrders = async (req, res) => {
    try {
        const { page, limit, skip } = parsePagination(req.query)
        const filter = { owner: req.user._id }
        const [orders, total] = await Promise.all([
            Order.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            Order.countDocuments(filter)
        ])

        return res.status(200).json({
            success: true,
            message: "Orders fetched successfully",
            count: orders.length,
            ...buildPaginationMeta(total, page, limit),
            data: orders
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// user: get single own order
const getUserOrderById = async (req, res) => {
    try {
        const { id } = req.params

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order id"
            })
        }

        const order = await Order.findOne({ _id: id, owner: req.user._id })

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            })
        }

        return res.status(200).json({
            success: true,
            message: "Order fetched successfully",
            data: order
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// user: cancel own order
const cancelUserOrder = async (req, res) => {
    try {
        const { id } = req.params

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order id"
            })
        }

        const order = await Order.findOne({ _id: id, owner: req.user._id })

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            })
        }

        const updatedOrder = await transitionOrderStatus(order._id, CANCELLABLE_ORDER_STATUSES, "cancelled")

        if (!updatedOrder) {
            const latestOrder = await Order.findById(order._id)
            return res.status(400).json({
                success: false,
                message: `Order cannot be cancelled when status is ${latestOrder ? latestOrder.status : order.status}`
            })
        }

        await releaseOrderStockAndCoupon(updatedOrder)
        updatedOrder.stockAdjusted = false
        updatedOrder.couponRedeemed = false

        return res.status(200).json({
            success: true,
            message: "Order cancelled successfully",
            data: updatedOrder
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// admin: list all orders with optional filters
const getAllOrders = async (req, res) => {
    try {
        const { status, search } = req.query
        const { page, limit, skip } = parsePagination(req.query)

        const filter = {}

        if (status) {
            filter.status = new RegExp(`^${escapeRegex(String(status).trim())}$`, "i")
        }

        const keyword = String(search || "").trim()

        if (keyword) {
            const regex = new RegExp(escapeRegex(keyword), "i")
            const matchedUsers = await User.find({
                $or: [
                    { fullName: regex },
                    { email: regex }
                ]
            }).select("_id").lean()

            filter.$or = [
                { tran_id: regex },
                { fullName: regex },
                { email: regex },
                { phone: regex },
                { owner: { $in: matchedUsers.map((user) => user._id) } }
            ]
        }

        const [total, orders] = await Promise.all([
            Order.countDocuments(filter),
            Order.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean()
        ])

        return res.status(200).json({
            success: true,
            message: "All orders fetched successfully",
            count: orders.length,
            ...buildPaginationMeta(total, page, limit),
            data: orders
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// admin: update order status
const updateOrderStatus = async (req, res) => {
    try {
        const { id } = req.params
        const { status } = req.body

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order id"
            })
        }

        const normalizedStatus = normalizeOrderStatus(status)

        if (!normalizedStatus || !ALLOWED_ORDER_STATUSES.includes(normalizedStatus)) {
            return res.status(400).json({
                success: false,
                message: `Invalid order status. Allowed: ${ALLOWED_ORDER_STATUSES.join(", ")}`
            })
        }

        const order = await Order.findById(id)

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            })
        }

        const shouldRelease = ["cancelled", "failed", "refund_required"].includes(normalizedStatus)
        const shouldApply = ["paid", "processing", "shipped", "delivered"].includes(normalizedStatus)

        if (shouldApply) {
            try {
                await applyOrderStockAndCoupon(order)
            } catch (error) {
                if (error.code === "INSUFFICIENT_STOCK") {
                    return res.status(400).json({
                        success: false,
                        message: error.message
                    })
                }
                if (error.code === "COUPON_UNAVAILABLE") {
                    return res.status(400).json({
                        success: false,
                        message: error.message
                    })
                }
                throw error
            }
        }

        const updatedOrder = await transitionOrderStatus(order._id, [order.status], normalizedStatus)

        if (!updatedOrder) {
            return res.status(409).json({
                success: false,
                message: "Order status changed concurrently. Please refresh and try again."
            })
        }

        if (shouldRelease) {
            await releaseOrderStockAndCoupon(updatedOrder)
            updatedOrder.stockAdjusted = false
            updatedOrder.couponRedeemed = false
        }

        return res.status(200).json({
            success: true,
            message: "Order status updated successfully",
            data: updatedOrder
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

module.exports = {
    getUserOrders,
    getUserOrderById,
    cancelUserOrder,
    getAllOrders,
    updateOrderStatus
}
