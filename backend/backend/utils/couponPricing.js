const User = require('../models/userSchema')
const { getEffectivePrice, roundMoney } = require('./cartPricing')

const getCouponOwnerId = (coupon) => {
    if (!coupon || !coupon.owner) return null
    if (coupon.owner._id) return coupon.owner._id
    return coupon.owner
}

const getCouponOwnerRole = async (coupon) => {
    if (!coupon || !coupon.owner) return null

    if (coupon.owner.role) {
        return coupon.owner.role
    }

    const ownerId = getCouponOwnerId(coupon)
    if (!ownerId) return null

    const owner = await User.findById(ownerId).select('role').lean()
    return owner?.role || null
}

const getCouponExpiryDate = (coupon) => coupon?.expiryDate || coupon?.expiresAt || null

const isCouponExpired = (coupon) => {
    const rawExpiry = getCouponExpiryDate(coupon)
    if (!rawExpiry) return false
    const expiry = new Date(rawExpiry)
    if (Number.isNaN(expiry.getTime())) return true
    return expiry.getTime() < Date.now()
}

const getCouponUsageLimit = (coupon) => {
    const rawLimit = coupon?.usageLimit ?? coupon?.maxUsage
    if (rawLimit === undefined || rawLimit === null || rawLimit === "") return null
    const limit = Number(rawLimit)
    return Number.isFinite(limit) && limit >= 0 ? limit : null
}

const getCouponUsageCount = (coupon) => {
    const count = Number(coupon?.usageCount)
    return Number.isFinite(count) && count > 0 ? count : 0
}

const isCouponUsageExhausted = (coupon) => {
    const limit = getCouponUsageLimit(coupon)
    if (limit === null) return false
    return getCouponUsageCount(coupon) >= limit
}

const getEligibleSubtotal = (carts = [], coupon, ownerRole) => {
    if (ownerRole === 'admin') {
        return roundMoney(
            carts.reduce((sum, item) => {
                const product = item?.productId
                if (!product) return sum
                return sum + getEffectivePrice(product) * (Number(item.quantity) || 0)
            }, 0)
        )
    }

    if (ownerRole === 'vendor') {
        const couponOwnerId = getCouponOwnerId(coupon)
        if (!couponOwnerId) return 0

        return roundMoney(
            carts.reduce((sum, item) => {
                const product = item?.productId
                if (!product) return sum

                const productOwnerId = product.owner?._id || product.owner
                if (!productOwnerId || String(productOwnerId) !== String(couponOwnerId)) {
                    return sum
                }

                return sum + getEffectivePrice(product) * (Number(item.quantity) || 0)
            }, 0)
        )
    }

    return 0
}

const calculateCouponDiscount = async ({ carts = [], coupon, subtotal = 0 }) => {
    const ownerRole = await getCouponOwnerRole(coupon)
    const eligibleSubtotal = getEligibleSubtotal(carts, coupon, ownerRole)

    let discount = 0
    if (eligibleSubtotal > 0) {
        discount = coupon.couponType === 'percent'
            ? (eligibleSubtotal * (Number(coupon.couponAmount) || 0)) / 100
            : Number(coupon.couponAmount) || 0
        discount = roundMoney(Math.min(Math.max(0, discount), eligibleSubtotal))
    }

    return {
        ownerRole,
        eligibleSubtotal,
        discount,
        subtotal: roundMoney(subtotal),
    }
}

module.exports = {
    getCouponOwnerRole,
    getCouponExpiryDate,
    isCouponExpired,
    getCouponUsageLimit,
    getCouponUsageCount,
    isCouponUsageExhausted,
    getEligibleSubtotal,
    calculateCouponDiscount,
}
