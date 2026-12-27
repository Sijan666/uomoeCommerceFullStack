const mongoose = require('mongoose')
const Review = require('../models/reviewSchema')
const Product = require('../models/productSchema')

const recalculateProductRating = async (productId) => {
    try {
        if (!productId || !mongoose.isValidObjectId(productId)) {
            return { rating: 0, numReviews: 0 }
        }

        const objectId = typeof productId === "string" ? new mongoose.Types.ObjectId(productId) : productId

        const stats = await Review.aggregate([
            { $match: { product: objectId } },
            {
                $group: {
                    _id: null,
                    averageRating: { $avg: "$rating" },
                    count: { $sum: 1 }
                }
            }
        ])

        const rating = stats.length ? Number(stats[0].averageRating.toFixed(2)) : 0
        const numReviews = stats.length ? stats[0].count : 0

        await Product.findByIdAndUpdate(objectId, { rating, numReviews })

        return { rating, numReviews }
    } catch (error) {
        console.log("recalculateProductRating error:", error.message)
        return { rating: 0, numReviews: 0 }
    }
}

module.exports = { recalculateProductRating }
