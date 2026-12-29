const Order = require('../models/orderSchema')
const Product = require('../models/productSchema')
const User = require('../models/userSchema')
const Review = require('../models/reviewSchema')
const { parsePagination, buildPaginationMeta } = require('../utils/pagination')

const LOW_STOCK_THRESHOLD = 5
const REVENUE_ELIGIBLE_STATUSES = ["paid", "processing", "shipped", "delivered"]

const normalizeStatusStage = {
    $addFields: {
        normalizedStatus: {
            $toLower: { $ifNull: ["$status", ""] }
        }
    }
}

// admin: analytics summary
const getAnalyticsController = async (req, res) => {
    try {
        const [
            totalOrders,
            totalProducts,
            totalCustomers,
            totalReviews,
            lowStockCount,
            ordersByStatus,
            revenueStats,
            recentOrders,
            topProducts
        ] = await Promise.all([
            Order.countDocuments(),
            Product.countDocuments(),
            User.countDocuments({ role: "user" }),
            Review.countDocuments(),
            Product.countDocuments({ stock: { $lte: LOW_STOCK_THRESHOLD } }),
            Order.aggregate([
                normalizeStatusStage,
                {
                    $group: {
                        _id: "$normalizedStatus",
                        count: { $sum: 1 },
                        revenue: {
                            $sum: {
                                $cond: [
                                    { $in: ["$normalizedStatus", REVENUE_ELIGIBLE_STATUSES] },
                                    { $ifNull: ["$amount", 0] },
                                    0
                                ]
                            }
                        }
                    }
                },
                { $sort: { count: -1, _id: 1 } }
            ]),
            Order.aggregate([
                normalizeStatusStage,
                {
                    $match: {
                        normalizedStatus: { $in: REVENUE_ELIGIBLE_STATUSES }
                    }
                },
                {
                    $group: {
                        _id: null,
                        revenue: { $sum: { $ifNull: ["$amount", 0] } },
                        orderCount: { $sum: 1 }
                    }
                }
            ]),
            Order.find().sort({ createdAt: -1, _id: -1 }).limit(5).lean(),
            Order.aggregate([
                normalizeStatusStage,
                {
                    $match: {
                        normalizedStatus: { $in: REVENUE_ELIGIBLE_STATUSES }
                    }
                },
                { $unwind: "$products" },
                {
                    $group: {
                        _id: "$products.title",
                        productId: { $first: "$products.productId" },
                        quantitySold: { $sum: { $ifNull: ["$products.quantity", 0] } },
                        revenue: {
                            $sum: {
                                $multiply: [
                                    { $ifNull: ["$products.price", 0] },
                                    { $ifNull: ["$products.quantity", 0] }
                                ]
                            }
                        }
                    }
                },
                { $sort: { revenue: -1, quantitySold: -1, _id: 1 } },
                { $limit: 5 }
            ])
        ])

        const totalRevenue = revenueStats.length
            ? Number((Number(revenueStats[0].revenue) || 0).toFixed(2))
            : 0
        const revenueOrderCount = revenueStats.length ? revenueStats[0].orderCount : 0
        const averageOrderValue = revenueOrderCount > 0
            ? Number((totalRevenue / revenueOrderCount).toFixed(2))
            : 0

        return res.status(200).json({
            success: true,
            message: "Analytics fetched successfully",
            data: {
                summary: {
                    totalOrders,
                    totalProducts,
                    totalCustomers,
                    totalReviews,
                    lowStockCount,
                    totalRevenue,
                    averageOrderValue
                },
                ordersByStatus: ordersByStatus.map((item) => ({
                    status: item._id,
                    count: item.count,
                    revenue: Number((Number(item.revenue) || 0).toFixed(2))
                })),
                recentOrders,
                topProducts: topProducts.map((item) => ({
                    title: item._id,
                    productId: item.productId,
                    quantitySold: item.quantitySold,
                    revenue: Number((Number(item.revenue) || 0).toFixed(2))
                }))
            }
        })
    } catch (error) {
        console.error("[ERROR] Analytics query failed:", error && error.message ? error.message : error)
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// admin: low stock products
const getLowStockProducts = async (req, res) => {
    try {
        const requestedThreshold = Number(req.query.threshold)
        const threshold = req.query.threshold !== undefined && !Number.isNaN(requestedThreshold)
            ? Math.max(0, requestedThreshold)
            : LOW_STOCK_THRESHOLD
        const { page, limit, skip } = parsePagination(req.query)
        const filter = { stock: { $lte: threshold } }

        const [total, products] = await Promise.all([
            Product.countDocuments(filter),
            Product.find(filter)
                .populate(["category", "subCategory", "owner"])
                .sort({ stock: 1, _id: 1 })
                .skip(skip)
                .limit(limit)
                .lean()
        ])

        return res.status(200).json({
            success: true,
            message: "Low stock products fetched successfully",
            threshold,
            count: products.length,
            ...buildPaginationMeta(total, page, limit),
            data: products
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

module.exports = { getAnalyticsController, getLowStockProducts }
