import { api } from "./api";
import { normalizeProduct } from "./mappers";

const normalizeWishlistProducts = (response) =>
  (Array.isArray(response?.data) ? response.data : [])
    .map(normalizeProduct)
    .filter((product) => product?.id);

export async function fetchWishlist() {
  const response = await api.get("/user/wishlist");
  return normalizeWishlistProducts(response);
}

export async function addWishlistItem(productId) {
  const response = await api.post("/user/wishlist", { productId });
  return normalizeWishlistProducts(response);
}

export async function removeWishlistItem(productId) {
  const response = await api.delete(`/user/wishlist/${encodeURIComponent(productId)}`);
  return normalizeWishlistProducts(response);
}
