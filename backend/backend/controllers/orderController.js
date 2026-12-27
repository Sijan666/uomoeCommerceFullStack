const mongoose = require('mongoose')
const Order = require('../models/orderSchema')
const User = require('../models/userSchema')
const { applyOrderStockAndCoupon, releaseOrderStockAndCoupon } = require('../utils/orderHelpers')

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const ALLOWED_ORDER_STATUSES = [
    "Pending",
    "Processing",
    "Shipped",
    "Delivered",
    "Cancelled",
    "paid",
    "failed",
    "pending"
]

// user: list own orders
const getUserOrders = async (req, res) => {
    try {
        const orders = await Order.find({ owner: req.user._id }).sort({ createdAt: -1 })

        return res.status(200).json({
            success: true,
            message: "Orders fetched successfully",
            count: orders.length,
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

        const currentStatus = String(order.status).toLowerCase()

        if (["cancelled", "delivered", "shipped"].includes(currentStatus)) {
            return res.status(400).json({
                success: false,
                message: `Order cannot be cancelled when status is ${order.status}`
            })
        }

        await releaseOrderStockAndCoupon(order)
        order.status = "Cancelled"
        await order.save()

        return res.status(200).json({
            success: true,
            message: "Order cancelled successfully",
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

// admin: list all orders with optional filters
const getAllOrders = async (req, res) => {
    try {
        const { status, search } = req.query
        const page = Math.max(1, parseInt(req.query.page, 10) || 1)
        const requestedLimit = parseInt(req.query.limit, 10)
        const limit = Number.isFinite(requestedLimit) && requestedLimit > 0 ? requestedLimit : 0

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
            }).select("_id")

            filter.$or = [
                { tran_id: regex },
                { fullName: regex },
                { email: regex },
                { phone: regex },
                { owner: { $in: matchedUsers.map((user) => user._id) } }
            ]
        }

        const total = await Order.countDocuments(filter)
        let query = Order.find(filter).sort({ createdAt: -1 })

        if (limit > 0) {
            query = query.skip((page - 1) * limit).limit(limit)
        }

        const orders = await query

        return res.status(200).json({
            success: true,
            message: "All orders fetched successfully",
            count: orders.length,
            total,
            page,
            limit: limit > 0 ? limit : total,
            totalPages: limit > 0 ? Math.ceil(total / limit) : total > 0 ? 1 : 0,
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

        if (!status || !ALLOWED_ORDER_STATUSES.includes(status)) {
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

        const normalizedStatus = String(status).toLowerCase()
        const shouldRelease = ["cancelled", "failed"].includes(normalizedStatus)
        const shouldApply = ["paid", "processing", "shipped", "delivered"].includes(normalizedStatus)

        if (shouldRelease) {
            await releaseOrderStockAndCoupon(order)
        } else if (shouldApply) {
            try {
                await applyOrderStockAndCoupon(order)
            } catch (error) {
                if (error.code === "INSUFFICIENT_STOCK") {
                    return res.status(400).json({
                        success: false,
                        message: error.message
                    })
                }
                throw error
            }
        }

        order.status = status
        await order.save()

        return res.status(200).json({
            success: true,
            message: "Order status updated successfully",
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

module.exports = {
    getUserOrders,
    getUserOrderById,
    cancelUserOrder,
    getAllOrders,
    updateOrderStatus
}
