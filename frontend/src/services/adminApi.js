import { api } from "./api";
import {
  normalizeCategory,
  normalizeCoupon,
  normalizeOrder,
  normalizeProduct,
  normalizeReview,
  normalizeStoreSettings,
  normalizeUser,
} from "./mappers";

const normalizeNewsletterSubscriber = (entry = {}) => ({
  id: entry._id || entry.id || entry.email || "",
  _id: entry._id || entry.id || "",
  email: String(entry.email || "").trim().toLowerCase(),
  status: entry.status || "subscribed",
  createdAt: entry.createdAt || "",
  updatedAt: entry.updatedAt || "",
});

export async function fetchUsers() {
  const response = await api.get("/admin/alluser");
  return (Array.isArray(response?.data) ? response.data : []).map(normalizeUser);
}

export async function fetchUser(userId) {
  const response = await api.get(`/admin/singleuser/${encodeURIComponent(userId)}`);
  return normalizeUser(response?.data || {});
}

export async function updateUser(userId, updates = {}) {
  const response = await api.post(
    `/admin/updateuser/${encodeURIComponent(userId)}`,
    updates,
  );
  return normalizeUser(response?.data || {});
}

export async function deleteUser(userId) {
  return api.delete(`/admin/deleteuser/${encodeURIComponent(userId)}`);
}

export async function fetchAdminOrders(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") params.append(key, value);
  });
  const query = params.toString();
  const response = await api.get(`/admin/orders${query ? `?${query}` : ""}`);
  return (Array.isArray(response?.data) ? response.data : []).map(normalizeOrder);
}

export async function updateAdminOrderStatus(orderId, status) {
  const response = await api.patch(
    `/admin/orders/${encodeURIComponent(orderId)}/status`,
    { status },
  );
  return normalizeOrder(response?.data || {});
}

export async function fetchAdminAnalytics() {
  const response = await api.get("/admin/analytics");
  return response?.data || {};
}

export async function fetchLowStockProducts(threshold) {
  const query = threshold !== undefined ? `?threshold=${encodeURIComponent(threshold)}` : "";
  const response = await api.get(`/admin/inventory/low-stock${query}`);
  return {
    threshold: Number(response?.threshold) || 5,
    products: (Array.isArray(response?.data) ? response.data : []).map(normalizeProduct),
  };
}

export async function fetchAdminCoupons() {
  const response = await api.get("/admin/coupons");
  return (Array.isArray(response?.data) ? response.data : []).map(normalizeCoupon);
}

export async function createAdminCoupon(payload) {
  const response = await api.post("/admin/coupons", payload);
  return normalizeCoupon(response?.data || {});
}

export async function updateAdminCoupon(couponId, payload) {
  const response = await api.patch(`/admin/coupons/${encodeURIComponent(couponId)}`, payload);
  return normalizeCoupon(response?.data || {});
}

export async function deleteAdminCoupon(couponId) {
  return api.delete(`/admin/coupons/${encodeURIComponent(couponId)}`);
}

export async function updateAdminCouponStatus(couponId, status) {
  const response = await api.patch(
    `/admin/coupons/${encodeURIComponent(couponId)}/status`,
    { status },
  );
  return normalizeCoupon(response?.data || {});
}

export async function fetchAdminSettings() {
  const response = await api.get("/admin/settings");
  return normalizeStoreSettings(response?.data || {});
}

export async function updateAdminSettings(settings) {
  const response = await api.patch("/admin/settings", settings);
  return normalizeStoreSettings(response?.data || {});
}

export async function fetchNewsletterSubscribers() {
  const response = await api.get("/admin/newsletter");
  return (Array.isArray(response?.data) ? response.data : []).map(
    normalizeNewsletterSubscriber,
  );
}

export async function fetchAdminReviews(productId) {
  const query = productId ? `?productId=${encodeURIComponent(productId)}` : "";
  const response = await api.get(`/admin/reviews${query}`);
  return (Array.isArray(response?.data) ? response.data : []).map(normalizeReview);
}

export async function deleteAdminReview(reviewId) {
  return api.delete(`/admin/review/${encodeURIComponent(reviewId)}`);
}

const normalizeAdminSubCategory = (subCategory = {}) => ({
  id: subCategory._id || subCategory.id || "",
  _id: subCategory._id || subCategory.id || "",
  name: subCategory.name || "",
  status: subCategory.status || "deactivate",
  parentCategory:
    subCategory.parentCategory && typeof subCategory.parentCategory === "object"
      ? normalizeCategory(subCategory.parentCategory)
      : normalizeCategory(subCategory.parentCategory || ""),
  categoryId:
    subCategory.parentCategory && typeof subCategory.parentCategory === "object"
      ? subCategory.parentCategory._id || subCategory.parentCategory.id || ""
      : subCategory.parentCategory || "",
  createdAt: subCategory.createdAt || "",
  updatedAt: subCategory.updatedAt || "",
});

export async function fetchAdminCategories() {
  const response = await api.get("/admin/categories");
  return (Array.isArray(response?.data) ? response.data : []).map(normalizeCategory);
}

export async function createAdminCategory(payload) {
  const response = await api.post("/admin/createcategory", payload);
  return normalizeCategory(response?.data || {});
}

export async function updateAdminCategory(categoryId, payload) {
  const response = await api.post(
    `/admin/updatecategory/${encodeURIComponent(categoryId)}`,
    payload,
  );
  return normalizeCategory(response?.data || {});
}

export async function updateAdminCategoryStatus(categoryId, status) {
  const response = await api.patch(
    `/admin/categorystatus/${encodeURIComponent(categoryId)}`,
    { status },
  );
  return normalizeCategory(response?.data || {});
}

export async function deleteAdminCategory(categoryId) {
  return api.delete(`/admin/deletecategory/${encodeURIComponent(categoryId)}`);
}

export async function fetchAdminSubCategories() {
  const response = await api.get("/admin/subcategories");
  return (Array.isArray(response?.data) ? response.data : []).map(
    normalizeAdminSubCategory,
  );
}

export async function createAdminSubCategory(payload) {
  const response = await api.post("/admin/createsubcategory", payload);
  return normalizeAdminSubCategory(response?.data || {});
}

export async function updateAdminSubCategory(subCategoryId, payload) {
  const response = await api.post(
    `/admin/updatesubcategory/${encodeURIComponent(subCategoryId)}`,
    payload,
  );
  return normalizeAdminSubCategory(response?.data || {});
}

export async function updateAdminSubCategoryStatus(subCategoryId, status) {
  const response = await api.patch(
    `/admin/subcategorystatus/${encodeURIComponent(subCategoryId)}`,
    { status },
  );
  return normalizeAdminSubCategory(response?.data || {});
}

export async function deleteAdminSubCategory(subCategoryId) {
  return api.delete(`/admin/deletesubcategory/${encodeURIComponent(subCategoryId)}`);
}

export { normalizeNewsletterSubscriber, normalizeAdminSubCategory };
