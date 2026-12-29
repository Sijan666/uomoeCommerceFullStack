const mongoose = require('mongoose')
const Wishlist = require('../models/wishlistSchema')
const Product = require('../models/productSchema')

const isDuplicateKeyError = (error) => Boolean(error && error.code === 11000)

const addProductToWishlistWithRetry = async (userId, productId) => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
            return await Wishlist.findOneAndUpdate(
                { user: userId },
                { $addToSet: { products: productId } },
                { new: true, upsert: true, setDefaultsOnInsert: true }
            )
                .populate('products')
                .lean()
        } catch (error) {
            if (isDuplicateKeyError(error) && attempt === 0) {
                continue
            }
            throw error
        }
    }

    return null
}

// add to wishlist
const addToWishlistController = async (req, res) => {
    try {
        const { productId } = req.body

        // Require userId from JWT; return 401 if missing
        if (!req.user || !req.user._id) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            })
        }
        const userId = req.user._id

        if (!productId) {
            return res.status(400).json({
                success: false,
                message: "Product ID is required"
            })
        }

        if (!mongoose.isValidObjectId(productId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product id"
            })
        }

        const existingProduct = await Product.findById(productId).select("_id").lean()

        if (!existingProduct) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            })
        }

        const wishlist = await addProductToWishlistWithRetry(userId, productId)
        const products = Array.isArray(wishlist?.products) ? wishlist.products : []

        return res.status(200).json({
            success: true,
            message: "Product added to wishlist successfully",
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

// remove from wishlist
const removeFromWishlistController = async (req, res) => {
    try {
        const { productId } = req.params

        // Require userId from JWT; return 401 if missing
        if (!req.user || !req.user._id) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            })
        }
        const userId = req.user._id

        if (!productId) {
            return res.status(400).json({
                success: false,
                message: "Product ID is required"
            })
        }

        if (!mongoose.isValidObjectId(productId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product id"
            })
        }

        const wishlist = await Wishlist.findOneAndUpdate(
            { user: userId },
            { $pull: { products: productId } },
            { new: true }
        )
            .populate('products')
            .lean()

        if (!wishlist) {
            return res.status(404).json({
                success: false,
                message: "Wishlist not found"
            })
        }

        const products = Array.isArray(wishlist.products) ? wishlist.products : []

        return res.status(200).json({
            success: true,
            message: "Product removed from wishlist successfully",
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

// get wishlist
const getWishlistController = async (req, res) => {
    try {
        // Require userId from JWT; return 401 if missing
        if (!req.user || !req.user._id) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            })
        }
        const userId = req.user._id

        const wishlist = await Wishlist.findOne({ user: userId })
            .populate('products')
            .lean()

        if (!wishlist || !wishlist.products || wishlist.products.length === 0) {
            return res.status(200).json({
                success: true,
                message: "Wishlist fetched successfully",
                count: 0,
                data: []
            })
        }

        return res.status(200).json({
            success: true,
            message: "Wishlist fetched successfully",
            count: wishlist.products.length,
            data: wishlist.products
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

module.exports = { addToWishlistController, removeFromWishlistController, getWishlistController }
