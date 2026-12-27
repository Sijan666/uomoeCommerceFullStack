import { api } from "./api";
import { normalizeCartItem, normalizeCartSummary, normalizeCouponValidation } from "./mappers";

export async function fetchCart(ownerId) {
  if (!ownerId) {
    return {
      items: [],
      summary: normalizeCartSummary({}, []),
    };
  }

  const response = await api.get(`/user/get/cart/${encodeURIComponent(ownerId)}`);
  const items = Array.isArray(response?.data)
    ? response.data.map(normalizeCartItem).filter(Boolean)
    : [];

  return {
    items,
    summary: normalizeCartSummary(response?.summary, items),
  };
}

export async function addCartItem(productId, quantity = 1) {
  const response = await api.post("/user/create/cart", {
    productId,
    quantity: Math.max(1, Number(quantity) || 1),
  });

  return response?.data || null;
}

export async function updateCartQuantity(cartId, type, quantity = 1) {
  const response = await api.post("/user/cart/incredecre", {
    cartId,
    type,
    quantity: Math.max(1, Number(quantity) || 1),
  });

  return response?.data || null;
}

export async function removeCartItem(cartId) {
  return api.delete(`/user/cart/${encodeURIComponent(cartId)}`);
}

export async function clearCart() {
  return api.delete("/user/cart/clear");
}

export async function validateCoupon(code) {
  const response = await api.post("/user/coupon/validate", {
    code: String(code || "").trim().toUpperCase(),
  });

  return normalizeCouponValidation(response?.data || {});
}
