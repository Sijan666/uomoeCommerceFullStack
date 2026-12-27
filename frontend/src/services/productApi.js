import { api, buildQuery } from "./api";
import {
  normalizeCategory,
  normalizeProduct,
  normalizeReview,
  slugifyProductTitle,
} from "./mappers";

export { slugifyProductTitle, normalizeProduct, normalizeReview };

export async function fetchProducts(filters = {}) {
  const query = buildQuery(filters);
  const response = await api.get(`/user/allproducts${query}`, { auth: false });
  const list = response?.product || response?.products || response?.data || [];
  return Array.isArray(list) ? list.map(normalizeProduct) : [];
}

export async function fetchProductsPage(filters = {}) {
  const query = buildQuery(filters);
  const response = await api.get(`/user/allproducts${query}`, { auth: false });
  const list = response?.product || response?.products || response?.data || [];
  const products = Array.isArray(list) ? list.map(normalizeProduct) : [];

  return {
    products,
    total: Number(response?.total) || products.length,
    page: Number(response?.page) || 1,
    limit: Number(response?.limit) || products.length,
    totalPages: Number(response?.totalPages) || 1,
  };
}

export async function fetchCategories() {
  const response = await api.get("/user/allcategories", { auth: false });
  const list = Array.isArray(response?.data) ? response.data : [];
  const names = list
    .map(normalizeCategory)
    .filter((category) => category?.name && category.status === "active")
    .map((category) => category.name);

  return [...new Set(names)];
}

export async function fetchAllCategories() {
  const response = await api.get("/user/allcategories", { auth: false });
  const list = Array.isArray(response?.data) ? response.data : [];
  return list.map(normalizeCategory).filter(Boolean);
}

export async function fetchSubCategories(categoryId) {
  const response = await api.get(`/user/category/${categoryId}/subcategory`, { auth: false });
  const list = Array.isArray(response?.data) ? response.data : [];
  return list.map(normalizeCategory).filter(Boolean);
}

export async function fetchProduct(slug) {
  const response = await api.get(`/user/single/product/${encodeURIComponent(slug)}`, {
    auth: false,
  });
  return normalizeProduct(response?.data || response?.product || {});
}

export const fetchProductBySlug = fetchProduct;
export const fetchProductById = fetchProduct;

export async function fetchProductReviews(productId) {
  const response = await api.get(`/user/products/${productId}/reviews`, { auth: false });
  const reviews = Array.isArray(response?.data) ? response.data.map(normalizeReview) : [];

  return {
    reviews,
    averageRating: Number(response?.averageRating) || 0,
    count: Number(response?.count) || reviews.length,
  };
}

const buildReviewFormData = (payload = {}) => {
  const formData = new FormData();

  if (payload.productId !== undefined) formData.append("productId", payload.productId);
  if (payload.rating !== undefined) formData.append("rating", payload.rating);
  if (payload.comment !== undefined) formData.append("comment", payload.comment);
  if (payload.headline !== undefined) formData.append("headline", payload.headline);

  if (Array.isArray(payload.images)) {
    payload.images.forEach((image) => {
      if (image) formData.append("image", image);
    });
  }

  if (Array.isArray(payload.deleteImage)) {
    payload.deleteImage.forEach((imageIndex) => {
      formData.append("deleteImage", imageIndex);
    });
  }

  return formData;
};

export async function createProductReview(payload) {
  const response = await api.post("/user/rating", buildReviewFormData(payload));
  return normalizeReview(response?.data || {});
}

export async function updateProductReview(reviewId, payload) {
  const response = await api.patch(`/user/rating/${reviewId}`, buildReviewFormData(payload));
  return normalizeReview(response?.data || {});
}

const appendFormValue = (formData, key, value) => {
  if (value === undefined || value === null || value === "") return;

  if (Array.isArray(value)) {
    value.forEach((entry) => {
      if (entry !== undefined && entry !== null && entry !== "") {
        formData.append(key, entry);
      }
    });
    return;
  }

  formData.append(key, value);
};

export async function createAdminProduct(payload = {}) {
  const formData = new FormData();
  const images = Array.isArray(payload.images) ? payload.images : [];

  [
    "title",
    "brand",
    "description",
    "shortDescription",
    "price",
    "discountPrice",
    "discountType",
    "category",
    "subCategory",
    "stock",
    "status",
    "thumbnail",
    "isMain",
  ].forEach((key) => appendFormValue(formData, key, payload[key]));
  appendFormValue(formData, "sizes", payload.sizes);
  appendFormValue(formData, "colors", payload.colors);
  appendFormValue(formData, "tags", payload.tags);
  images.forEach((image) => {
    if (image) formData.append("image", image);
  });

  const response = await api.post("/vendor/createproduct", formData);
  return normalizeProduct(response?.product || response?.data || {});
}

export async function updateAdminProduct(productId, payload = {}) {
  const formData = new FormData();
  const images = Array.isArray(payload.images) ? payload.images : [];

  [
    "title",
    "brand",
    "description",
    "shortDescription",
    "price",
    "discountPrice",
    "discountType",
    "category",
    "subCategory",
    "stock",
    "status",
    "thumbnail",
    "isMain",
    "deleteImage",
  ].forEach((key) => appendFormValue(formData, key, payload[key]));
  appendFormValue(formData, "sizes", payload.sizes);
  appendFormValue(formData, "colors", payload.colors);
  appendFormValue(formData, "tags", payload.tags);
  images.forEach((image) => {
    if (image) formData.append("photo", image);
  });

  const response = await api.post(
    `/vendor/updateproduct/${encodeURIComponent(productId)}`,
    formData,
  );
  return response;
}

export async function deleteAdminProduct(productId) {
  return api.delete(`/vendor/product/delete/${encodeURIComponent(productId)}`);
}

export async function bulkUploadAdminProducts(file) {
  const formData = new FormData();
  formData.append("file", file);
  return api.post("/vendor/bulk/productupload", formData);
}

export async function exportAdminProducts() {
  const blob = await api.get("/vendor/export/products", { responseType: "blob" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "products.xlsx";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return blob;
}
