const mongoose = require('mongoose')
const Product = require('../models/productSchema');
const Cart = require('../models/cartSchema');
const { getCartSummary } = require('../utils/cartPricing');

const normalizeVariantValue = (options = [], requestedValue = "") => {
    const requested = String(requestedValue || "").trim();
    if (!requested) return "";

    const match = (Array.isArray(options) ? options : []).find(
        (option) => String(option || "").trim().toLowerCase() === requested.toLowerCase()
    );

    return match === undefined ? null : String(match).trim();
};

const isDuplicateKeyError = (error) => Boolean(error && error.code === 11000);

const addCartItemWithRetry = async ({ userId, productId, size, color, requestedQuantity, stock }) => {
    const key = { owner: userId, productId, size, color };
    const availableStock = Number(stock) || 0;

    if (requestedQuantity > availableStock) {
        const existing = await Cart.findOne(key).select("_id").lean();
        return { status: "insufficient_stock", existed: Boolean(existing) };
    }

    for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
            const updated = await Cart.findOneAndUpdate(
                { ...key, quantity: { $lte: availableStock - requestedQuantity } },
                { $inc: { quantity: requestedQuantity } },
                { new: true }
            ).lean();

            if (updated) {
                return { status: "updated", item: updated };
            }

            const existing = await Cart.findOne(key).select("_id").lean();
            if (existing) {
                return { status: "insufficient_stock", existed: true };
            }

            const created = await Cart.create({
                ...key,
                quantity: requestedQuantity
            });
            return {
                status: "created",
                item: typeof created.toObject === "function" ? created.toObject() : created
            };
        } catch (error) {
            if (isDuplicateKeyError(error) && attempt === 0) {
                continue;
            }
            throw error;
        }
    }

    return { status: "insufficient_stock", existed: true };
};

const getCartPayload = async (userId) => {
    const carts = await Cart.find({ owner: userId }).populate("productId").lean();

    return {
        items: carts,
        count: carts.length,
        summary: getCartSummary(carts),
    };
};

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

        if (!mongoose.isValidObjectId(productId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product id"
            });
        }

        const requestedQuantity = Math.max(1, Math.floor(Number(quantity) || 1));

        const existingProduct = await Product.findById(productId)
            .select("_id stock sizes colors")
            .lean();

        if (!existingProduct) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        const requestedSize = String(req.body.size || "").trim();
        const requestedColor = String(req.body.color || "").trim();
        const size = normalizeVariantValue(existingProduct.sizes, requestedSize);
        const color = normalizeVariantValue(existingProduct.colors, requestedColor);

        if (size === null) {
            return res.status(400).json({
                success: false,
                message: "Selected size is not available for this product"
            });
        }

        if (color === null) {
            return res.status(400).json({
                success: false,
                message: "Selected color is not available for this product"
            });
        }

        const result = await addCartItemWithRetry({
            userId,
            productId,
            size,
            color,
            requestedQuantity,
            stock: existingProduct.stock
        });

        if (result.status === "insufficient_stock") {
            return res.status(400).json({
                success: false,
                message: result.existed
                    ? "Requested quantity exceeds available stock"
                    : "Product is currently out of stock"
            });
        }

        const payload = await getCartPayload(userId);
        const wasCreated = result.status === "created";

        return res.status(wasCreated ? 201 : 200).json({
            success: true,
            message: wasCreated
                ? "Product added to cart successfully"
                : "Cart item quantity updated successfully",
            count: payload.count,
            summary: payload.summary,
            data: payload.items
        });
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

        if (!mongoose.isValidObjectId(cartId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid cart item id"
            });
        }

        if (type !== "plus" && type !== "minus") {
            return res.status(400).json({
                success: false,
                message: "Invalid Data"
            });
        }

        const amount = Math.max(1, Math.floor(Number(quantity) || 1));
        let query = { _id: cartId, owner: userId };

        let existingCart = await Cart.findOne(query)
            .populate("productId", "stock")
            .lean();

        if (!existingCart) {
            return res.status(404).json({
                success: false,
                message: "Cart item not found"
            });
        }

        let removed = false;

        // handle increment
        if (type == "plus") {
            let total = existingCart.quantity + amount;

            if (existingCart.productId && total > existingCart.productId.stock) {
                return res.status(400).json({
                    success: false,
                    message: "Requested quantity exceeds available stock"
                });
            }

            await Cart.updateOne(
                { _id: existingCart._id, owner: userId },
                { $set: { quantity: total } }
            );
        } else {
            // handle decrement and remove if below 1
            let nextQuantity = existingCart.quantity - amount;

            if (nextQuantity < 1) {
                await Cart.deleteOne({ _id: existingCart._id, owner: userId });
                removed = true;
            } else {
                await Cart.updateOne(
                    { _id: existingCart._id, owner: userId },
                    { $set: { quantity: nextQuantity } }
                );
            }
        }

        const payload = await getCartPayload(userId);

        return res.status(200).json({
            success: true,
            message: removed ? "Item removed from cart" : "Cart updated successfully",
            count: payload.count,
            summary: payload.summary,
            data: payload.items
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

        let carts = await Cart.find({ owner: userId }).populate("productId").lean();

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

        const payload = await getCartPayload(userId);

        return res.status(200).json({
            success: true,
            message: "Item removed from cart",
            count: payload.count,
            summary: payload.summary,
            data: payload.items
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
            count: 0,
            summary: {
                totalItems: 0,
                totalQuantity: 0,
                subtotal: 0,
                total: 0
            },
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
