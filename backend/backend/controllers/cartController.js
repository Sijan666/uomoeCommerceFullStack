const mongoose = require('mongoose')
let Product = require('../models/productSchema');
let Cart = require('../models/cartSchema');
const { getCartSummary } = require('../utils/cartPricing');

// create cart
const createCart = async (req, res) => {
    try {
        let { productId, quantity = 1 } = req.body;

        // Require userId from JWT; return 401 if missing
        if (!req.user || !req.user._id) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            });
        }
        const userId = req.user._id;

        if (!productId) {
            return res.status(400).json({
                success: false,
                message: "Product ID is required"
            });
        }

        let existingProduct = await Product.findOne({ _id: productId });

        if (!existingProduct) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        let existingCart = await Cart.findOne({ productId: productId, owner: userId });

        if (existingCart) {
            let total = existingCart.quantity + Number(quantity);

            if (total > existingProduct.stock) {
                return res.status(400).json({
                    success: false,
                    message: "Requested quantity exceeds available stock"
                });
            }

            // save updated cart quantity
            existingCart.quantity = total;
            await existingCart.save();
            return res.status(200).json({
                success: true,
                message: "Cart item quantity updated successfully",
                data: existingCart
            });
        }

        if (existingProduct.stock >= Number(quantity)) {
            let cart = await new Cart({
                productId,
                quantity: Number(quantity),
                owner: userId
            }).save();

            return res.status(201).json({
                success: true,
                message: "Product added to cart successfully",
                data: cart
            });
        } else {
            return res.status(400).json({
                success: false,
                message: "Product is currently out of stock"
            });
        }
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to add product to cart",
            error: error.message
        });
    }
};

// increment or decrement
const increDecre = async (req, res) => {
    try {
        let { cartId, quantity = 1, type } = req.body;

        // Require userId from JWT; return 401 if missing
        if (!req.user || !req.user._id) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            });
        }
        const userId = req.user._id;

        if (!cartId || !type) {
            return res.status(400).json({
                success: false,
                message: "Invalid Data"
            });
        }

        let query = { _id: cartId, owner: userId };

        let existingCart = await Cart.findOne(query).populate("productId");

        if (!existingCart) {
            return res.status(404).json({
                success: false,
                message: "Cart item not found"
            });
        }

        // handle increment
        if (type == "plus") {
            let total = existingCart.quantity + Number(quantity);

            if (existingCart.productId && total > existingCart.productId.stock) {
                return res.status(400).json({
                    success: false,
                    message: "Requested quantity exceeds available stock"
                });
            } else {
                existingCart.quantity = total;
            }
        } else if (type == "minus") {
            // handle decrement and remove if below 1
            existingCart.quantity = existingCart.quantity - Number(quantity);

            if (existingCart.quantity < 1) {
                // delete cart if quantity becomes less than 1
                await Cart.findByIdAndDelete(cartId);

                return res.status(200).json({
                    success: true,
                    message: "Item removed from cart"
                });
            }
        }

        await existingCart.save();

        return res.status(200).json({
            success: true,
            message: "Cart updated successfully",
            data: existingCart
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to update cart quantity",
            error: error.message
        });
    }
};

// get user cart
const getCart = async (req, res) => {
    try {
        // Require userId from JWT; return 401 if missing
        if (!req.user || !req.user._id) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            });
        }
        const userId = req.user._id;

        let owner = req.params.owner;

        if (!owner) {
            return res.status(400).json({
                success: false,
                message: "Owner is required"
            });
        }

        // Safe authorization check: only allow user to view their own cart
        if (String(userId) !== String(owner)) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to view this cart"
            });
        }

        let carts = await Cart.find({ owner: userId }).populate("productId");

        if (!carts || carts.length == 0) {
            return res.status(200).json({
                success: true,
                message: "Cart is empty",
                count: 0,
                summary: {
                    totalItems: 0,
                    totalQuantity: 0,
                    subtotal: 0,
                    total: 0
                },
                data: []
            });
        }

        return res.status(200).json({
            success: true,
            message: "Cart fetched successfully",
            count: carts.length,
            summary: getCartSummary(carts),
            data: carts
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to fetch cart items",
            error: error.message
        });
    }
};

// remove a cart item
const removeCartItem = async (req, res) => {
    try {
        // Require userId from JWT; return 401 if missing
        if (!req.user || !req.user._id) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            });
        }
        const userId = req.user._id;

        const { cartId } = req.params;

        if (!mongoose.isValidObjectId(cartId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid cart item id"
            });
        }

        // Use userId from JWT (not req.params.owner) for ownership check
        const deletedItem = await Cart.findOneAndDelete({
            _id: cartId,
            owner: userId
        });

        if (!deletedItem) {
            return res.status(404).json({
                success: false,
                message: "Cart item not found"
            });
        }

        const remainingCarts = await Cart.find({ owner: userId }).populate("productId");

        return res.status(200).json({
            success: true,
            message: "Item removed from cart",
            summary: getCartSummary(remainingCarts),
            data: remainingCarts
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to remove cart item",
            error: error.message
        });
    }
};

// clear the whole cart
const clearCart = async (req, res) => {
    try {
        // Require userId from JWT; return 401 if missing
        if (!req.user || !req.user._id) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            });
        }
        const userId = req.user._id;

        const result = await Cart.deleteMany({ owner: userId });

        return res.status(200).json({
            success: true,
            message: "Cart cleared successfully",
            deletedCount: result.deletedCount,
            data: []
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to clear cart",
            error: error.message
        });
    }
};

module.exports = { createCart, increDecre, getCart, removeCartItem, clearCart };