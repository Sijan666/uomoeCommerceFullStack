const roundMoney = (value) => Number((Number(value) || 0).toFixed(2))

const isDiscountActive = (product) => {
    if (!product || !product.discountType) return false

    const rawDate = product.discountDate
    if (rawDate === undefined || rawDate === null || rawDate === "") {
        return true
    }

    const expiry = new Date(rawDate)
    if (Number.isNaN(expiry.getTime())) return false

    // Treat the selected discount date as valid through the end of that day.
    expiry.setHours(23, 59, 59, 999)
    return expiry.getTime() >= Date.now()
}

const getEffectivePrice = (product) => {
    if (!product) return 0

    const price = Number(product.price) || 0
    const discountPrice = Number(product.discountPrice) || 0

    if (!isDiscountActive(product)) {
        return roundMoney(price)
    }

    if (product.discountType === "percent") {
        return Math.max(0, roundMoney(price - (price * discountPrice) / 100))
    }

    if (product.discountType === "fixed") {
        return Math.max(0, roundMoney(price - discountPrice))
    }

    return roundMoney(price)
}

const getCartSummary = (carts = []) => {
    let subtotal = 0
    let totalItems = 0
    let totalQuantity = 0

    carts.forEach((item) => {
        if (!item || !item.productId) return
        const quantity = Number(item.quantity) || 0
        subtotal += getEffectivePrice(item.productId) * quantity
        totalItems += 1
        totalQuantity += quantity
    })

    const roundedSubtotal = roundMoney(subtotal)

    return {
        totalItems,
        totalQuantity,
        subtotal: roundedSubtotal,
        total: roundedSubtotal,
    }
}

module.exports = { roundMoney, isDiscountActive, getEffectivePrice, getCartSummary }
