import { api } from "./api";
import { normalizeCartItem, normalizeCartSummary, normalizeCouponValidation } from "./mappers";

const normalizeCartResponse = (response) => {
  if (!response || !Array.isArray(response.data)) return null;

  const items = response.data.map(normalizeCartItem).filter(Boolean);

  return {
    items,
    summary: normalizeCartSummary(response.summary, items),
  };
};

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

export async function addCartItem(productId, quantity = 1, size = "", color = "") {
  const response = await api.post("/user/create/cart", {
    productId,
    quantity: Math.max(1, Number(quantity) || 1),
    size: String(size || "").trim(),
    color: String(color || "").trim(),
  });

  return normalizeCartResponse(response);
}

export async function updateCartQuantity(cartId, type, quantity = 1) {
  const response = await api.post("/user/cart/incredecre", {
    cartId,
    type,
    quantity: Math.max(1, Number(quantity) || 1),
  });

  return normalizeCartResponse(response);
}

export async function removeCartItem(cartId) {
  const response = await api.delete(`/user/cart/${encodeURIComponent(cartId)}`);

  return normalizeCartResponse(response);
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
