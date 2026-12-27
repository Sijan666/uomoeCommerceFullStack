const Order = require('../models/orderSchema')
const Product = require('../models/productSchema')
const User = require('../models/userSchema')
const Review = require('../models/reviewSchema')

const LOW_STOCK_THRESHOLD = 5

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
                {
                    $group: {
                        _id: "$status",
                        count: { $sum: 1 },
                        revenue: { $sum: "$amount" }
                    }
                }
            ]),
            Order.aggregate([
                {
                    $match: {
                        status: { $nin: ["pending", "failed", "cancelled", "Pending", "Failed", "Cancelled"] }
                    }
                },
                {
                    $group: {
                        _id: null,
                        revenue: { $sum: "$amount" },
                        orderCount: { $sum: 1 }
                    }
                }
            ]),
            Order.find().sort({ createdAt: -1 }).limit(5),
            Order.aggregate([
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
                { $sort: { revenue: -1 } },
                { $limit: 5 }
            ])
        ])

        const totalRevenue = revenueStats.length ? Number(revenueStats[0].revenue.toFixed(2)) : 0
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
                    revenue: Number((item.revenue || 0).toFixed(2))
                })),
                recentOrders,
                topProducts: topProducts.map((item) => ({
                    title: item._id,
                    productId: item.productId,
                    quantitySold: item.quantitySold,
                    revenue: Number((item.revenue || 0).toFixed(2))
                }))
            }
        })
    } catch (error) {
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

        const products = await Product.find({ stock: { $lte: threshold } })
            .populate(["category", "subCategory", "owner"])
            .sort({ stock: 1 })

        return res.status(200).json({
            success: true,
            message: "Low stock products fetched successfully",
            threshold,
            count: products.length,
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
