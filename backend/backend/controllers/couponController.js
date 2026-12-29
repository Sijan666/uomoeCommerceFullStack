const mongoose = require('mongoose')
const Coupon = require('../models/couponSchema')
const Cart = require('../models/cartSchema')
const { getCartSummary, roundMoney } = require('../utils/cartPricing')
const {
    calculateCouponDiscount,
    isCouponExpired,
    isCouponUsageExhausted
} = require('../utils/couponPricing')
const { parsePagination, buildPaginationMeta } = require('../utils/pagination')

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const parseUsageLimitInput = (rawValue) => {
    if (rawValue === undefined) return { provided: false, value: null }
    if (rawValue === null || rawValue === "") return { provided: true, value: null }

    const parsed = Number(rawValue)
    if (!Number.isInteger(parsed) || parsed < 0) {
        return { provided: true, value: NaN }
    }

    return { provided: true, value: parsed }
}

// create coupon
const createCoupon = async (req, res) => {
    try {
        const { couponType, couponAmount, minimumAmount, status, expiryDate } = req.body
        const owner = req.user && req.user._id ? req.user._id : null
        const code = String(req.body.code || "").trim().toUpperCase()
        const rawUsageLimit = req.body.usageLimit !== undefined
            ? req.body.usageLimit
            : (req.body.maxUsage !== undefined ? req.body.maxUsage : req.body.maxUses)
        const usageLimitInput = parseUsageLimitInput(rawUsageLimit)

        if (!code || !couponType || couponAmount === undefined || couponAmount === "" || !owner) {
            return res.status(400).json({
                success: false,
                message: "Please fill all the fields"
            })
        }

        if (couponType !== "percent" && couponType !== "fixed") {
            return res.status(400).json({
                success: false,
                message: "Coupon type must be 'percent' or 'fixed'"
            })
        }

        const amount = Number(couponAmount)

        if (Number.isNaN(amount) || amount <= 0) {
            return res.status(400).json({
                success: false,
                message: "Coupon amount must be greater than zero"
            })
        }

        if (couponType === "percent" && amount >= 100) {
            return res.status(400).json({
                success: false,
                message: "Discount percentage can't be 100 or more"
            })
        }

        if (minimumAmount !== undefined && minimumAmount !== "" && Number(minimumAmount) < 0) {
            return res.status(400).json({
                success: false,
                message: "Minimum amount cannot be negative"
            })
        }

        if (status !== undefined && !["active", "deactive"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Coupon status must be 'active' or 'deactive'"
            })
        }

        if (usageLimitInput.provided && Number.isNaN(usageLimitInput.value)) {
            return res.status(400).json({
                success: false,
                message: "Coupon usage limit must be a non-negative integer"
            })
        }

        let parsedExpiryDate = null
        if (expiryDate !== undefined && expiryDate !== null && expiryDate !== "") {
            parsedExpiryDate = new Date(expiryDate)
            if (Number.isNaN(parsedExpiryDate.getTime())) {
                return res.status(400).json({
                    success: false,
                    message: "Coupon expiry date must be valid"
                })
            }
        }

        const existingCoupon = await Coupon.findOne({
            code: new RegExp(`^${escapeRegex(code)}$`, "i")
        })

        if (existingCoupon) {
            return res.status(400).json({
                success: false,
                message: "Coupon already exists"
            })
        }

        const coupon = await new Coupon({
            code,
            couponType,
            couponAmount: amount,
            minimumAmount: minimumAmount !== undefined && minimumAmount !== "" ? Number(minimumAmount) : 0,
            expiryDate: parsedExpiryDate,
            usageLimit: usageLimitInput.provided ? usageLimitInput.value : null,
            usageCount: 0,
            status: status || "active",
            owner
        }).save()

        return res.status(201).json({
            success: true,
            message: "Coupon created successfully",
            data: coupon
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// validate coupon against the authenticated user's cart
const validateCoupon = async (req, res) => {
    try {
        const userId = req.user._id
        const rawCode = String(req.body.code || "").trim().toUpperCase()

        if (!rawCode) {
            return res.status(400).json({
                success: false,
                message: "Coupon code is required"
            })
        }

        const existingCoupon = await Coupon.findOne({
            code: new RegExp(`^${escapeRegex(rawCode)}$`, "i")
        })

        if (!existingCoupon) {
            return res.status(404).json({
                success: false,
                message: "Invalid coupon code"
            })
        }

        if (String(existingCoupon.status || "").toLowerCase() !== "active") {
            return res.status(400).json({
                success: false,
                message: "Coupon is inactive"
            })
        }

        if (isCouponExpired(existingCoupon)) {
            return res.status(400).json({
                success: false,
                message: "Coupon has expired"
            })
        }

        if (isCouponUsageExhausted(existingCoupon)) {
            return res.status(400).json({
                success: false,
                message: "Coupon has reached its usage limit"
            })
        }

        const alreadyRedeemed = (existingCoupon.redeemCustomers || []).some(
            (customerId) => String(customerId) === String(userId)
        )

        if (alreadyRedeemed) {
            return res.status(400).json({
                success: false,
                message: "You have already used this coupon"
            })
        }

        const carts = await Cart.find({ owner: userId }).populate("productId").lean()
        const summary = getCartSummary(carts)

        if (!carts.length || summary.subtotal <= 0) {
            return res.status(400).json({
                success: false,
                message: "Cart is empty"
            })
        }

        const couponResult = await calculateCouponDiscount({
            carts,
            coupon: existingCoupon,
            subtotal: summary.subtotal,
        })

        if (couponResult.eligibleSubtotal <= 0 || couponResult.discount <= 0) {
            return res.status(400).json({
                success: false,
                message: "Coupon is not applicable to items in your cart"
            })
        }

        if (couponResult.eligibleSubtotal < existingCoupon.minimumAmount) {
            return res.status(400).json({
                success: false,
                message: `Please add at least ${existingCoupon.minimumAmount} taka to use this coupon.`
            })
        }

        const discount = couponResult.discount
        const total = roundMoney(Math.max(0, summary.subtotal - discount))

        return res.status(200).json({
            success: true,
            message: "Coupon applied successfully",
            data: {
                code: existingCoupon.code,
                couponType: existingCoupon.couponType,
                couponAmount: existingCoupon.couponAmount,
                minimumAmount: existingCoupon.minimumAmount,
                subtotal: summary.subtotal,
                discount,
                total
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

// admin: list all coupons
const getAllCoupons = async (req, res) => {
    try {
        const { status } = req.query
        const filter = {}

        if (status) {
            if (!["active", "deactive"].includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Coupon status must be 'active' or 'deactive'"
                })
            }
            filter.status = status
        }

        const { page, limit, skip } = parsePagination(req.query)
        const [total, coupons] = await Promise.all([
            Coupon.countDocuments(filter),
            Coupon.find(filter)
                .populate("owner", "fullName email")
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean()
        ])

        return res.status(200).json({
            success: true,
            message: "Coupons fetched successfully",
            count: coupons.length,
            ...buildPaginationMeta(total, page, limit),
            data: coupons
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// admin: update coupon
const updateCoupon = async (req, res) => {
    try {
        const { id } = req.params

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid coupon id"
            })
        }

        const existingCoupon = await Coupon.findById(id)

        if (!existingCoupon) {
            return res.status(404).json({
                success: false,
                message: "Coupon not found"
            })
        }

        const { code, couponType, couponAmount, minimumAmount, status, expiryDate } = req.body
        const rawUsageLimit = req.body.usageLimit !== undefined
            ? req.body.usageLimit
            : (req.body.maxUsage !== undefined ? req.body.maxUsage : req.body.maxUses)
        const usageLimitInput = parseUsageLimitInput(rawUsageLimit)

        if (usageLimitInput.provided && Number.isNaN(usageLimitInput.value)) {
            return res.status(400).json({
                success: false,
                message: "Coupon usage limit must be a non-negative integer"
            })
        }

        if (code !== undefined) {
            const normalizedCode = String(code).trim().toUpperCase()
            if (!normalizedCode) {
                return res.status(400).json({
                    success: false,
                    message: "Coupon code cannot be empty"
                })
            }
            const duplicateCoupon = await Coupon.findOne({
                code: new RegExp(`^${escapeRegex(normalizedCode)}$`, "i"),
                _id: { $ne: id }
            })
            if (duplicateCoupon) {
                return res.status(400).json({
                    success: false,
                    message: "Coupon already exists"
                })
            }
            existingCoupon.code = normalizedCode
        }

        if (couponType !== undefined) {
            if (!["percent", "fixed"].includes(couponType)) {
                return res.status(400).json({
                    success: false,
                    message: "Coupon type must be 'percent' or 'fixed'"
                })
            }
            existingCoupon.couponType = couponType
        }

        if (couponAmount !== undefined) {
            const amount = Number(couponAmount)
            if (Number.isNaN(amount) || amount <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Coupon amount must be greater than zero"
                })
            }
            if (existingCoupon.couponType === "percent" && amount >= 100) {
                return res.status(400).json({
                    success: false,
                    message: "Discount percentage can't be 100 or more"
                })
            }
            existingCoupon.couponAmount = amount
        }

        if (existingCoupon.couponType === "percent" && existingCoupon.couponAmount >= 100) {
            return res.status(400).json({
                success: false,
                message: "Discount percentage can't be 100 or more"
            })
        }

        if (minimumAmount !== undefined) {
            const parsedMinimum = Number(minimumAmount)
            if (Number.isNaN(parsedMinimum) || parsedMinimum < 0) {
                return res.status(400).json({
                    success: false,
                    message: "Minimum amount cannot be negative"
                })
            }
            existingCoupon.minimumAmount = parsedMinimum
        }

        if (expiryDate !== undefined) {
            if (expiryDate === null || expiryDate === "") {
                existingCoupon.expiryDate = null
            } else {
                const parsedExpiryDate = new Date(expiryDate)
                if (Number.isNaN(parsedExpiryDate.getTime())) {
                    return res.status(400).json({
                        success: false,
                        message: "Coupon expiry date must be valid"
                    })
                }
                existingCoupon.expiryDate = parsedExpiryDate
            }
        }

        if (usageLimitInput.provided) {
            existingCoupon.usageLimit = usageLimitInput.value
        }

        if (status !== undefined) {
            if (!["active", "deactive"].includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Coupon status must be 'active' or 'deactive'"
                })
            }
            existingCoupon.status = status
        }

        await existingCoupon.save()

        return res.status(200).json({
            success: true,
            message: "Coupon updated successfully",
            data: existingCoupon
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// admin: delete coupon
const deleteCoupon = async (req, res) => {
    try {
        const { id } = req.params

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid coupon id"
            })
        }

        const deletedCoupon = await Coupon.findByIdAndDelete(id)

        if (!deletedCoupon) {
            return res.status(404).json({
                success: false,
                message: "Coupon not found"
            })
        }

        return res.status(200).json({
            success: true,
            message: "Coupon deleted successfully"
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// admin: activate/deactivate coupon
const updateCouponStatus = async (req, res) => {
    try {
        const { id } = req.params
        const { status } = req.body

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid coupon id"
            })
        }

        if (!["active", "deactive"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Coupon status must be 'active' or 'deactive'"
            })
        }

        const updatedCoupon = await Coupon.findByIdAndUpdate(id, { status }, { new: true })

        if (!updatedCoupon) {
            return res.status(404).json({
                success: false,
                message: "Coupon not found"
            })
        }

        return res.status(200).json({
            success: true,
            message: "Coupon status updated successfully",
            data: updatedCoupon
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
    createCoupon,
    validateCoupon,
    getAllCoupons,
    updateCoupon,
    deleteCoupon,
    updateCouponStatus
}
