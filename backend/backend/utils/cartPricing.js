const roundMoney = (value) => Number((Number(value) || 0).toFixed(2))

const getEffectivePrice = (product) => {
    if (!product) return 0

    const price = Number(product.price) || 0
    const discountPrice = Number(product.discountPrice) || 0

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

module.exports = { roundMoney, getEffectivePrice, getCartSummary }
