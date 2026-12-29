import { useEffect, useState } from "react";
import { api } from "../../services/api";
import { normalizeProduct } from "../../services/mappers";
import { fetchProducts } from "../../services/productApi";

const DEFAULT_LOW_STOCK_THRESHOLD = 5;

export async function fetchLowStockProducts(threshold = DEFAULT_LOW_STOCK_THRESHOLD) {
  const requested = Number(threshold);
  const safeThreshold = Number.isFinite(requested)
    ? Math.max(0, requested)
    : DEFAULT_LOW_STOCK_THRESHOLD;

  try {
    const response = await api.get(
      `/admin/inventory/low-stock?threshold=${encodeURIComponent(safeThreshold)}`,
    );
    const list = Array.isArray(response?.data)
      ? response.data
      : Array.isArray(response?.products)
        ? response.products
        : [];

    return list
      .map(normalizeProduct)
      .filter((product) => Number(product.stock) <= safeThreshold)
      .sort((a, b) => Number(a.stock) - Number(b.stock));
  } catch {
    try {
      const products = await fetchProducts();
      return (Array.isArray(products) ? products : [])
        .filter((product) => Number(product?.stock) <= safeThreshold)
        .sort((a, b) => Number(a?.stock) - Number(b?.stock));
    } catch {
      return [];
    }
  }
}

export async function fetchUsers() {
  const response = await api.get("/admin/users");
  const list = Array.isArray(response?.data) ? response.data : [];

  return list.map((account = {}) => ({
    id: account._id || account.id || "",
    _id: account._id || account.id || "",
    fullName: account.fullName || account.name || "",
    email: account.email || "",
    role: account.role || "user",
    isVerified: Boolean(account.isVerified),
    authProvider: account.authProvider === "google" ? "google" : "local",
    createdAt: account.createdAt || "",
  }));
}

export const ORDER_STATUSES = ["Pending", "Processing", "Shipped", "Delivered", "Cancelled"];

// Older builds persisted admin catalog, promo, settings, activity and newsletter
// records in localStorage. Remove those legacy keys; business data now comes from
// the backend API only.
const LEGACY_STORAGE_KEYS = [
  "uomo_admin_catalog_v1",
  "uomo_admin_promos_v1",
  "uomo_admin_flash_sale_v1",
  "uomo_admin_store_settings_v1",
  "uomo_admin_activity_v1",
  "uomo_newsletter_emails",
];

export const purgeLegacySeeds = () => {
  LEGACY_STORAGE_KEYS.forEach((key) => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage access errors.
    }
  });
};

let activityEntries = [];
const activityListeners = new Set();

export const appendActivity = (action, detail) => {
  const entry = {
    id: `ACT-${Date.now()}-${Math.floor(Math.random() * 9000) + 1000}`,
    action,
    detail,
    time: new Date().toISOString(),
  };
  activityEntries = [entry, ...activityEntries].slice(0, 40);
  activityListeners.forEach((listener) => listener(activityEntries));
};

export function useActivityLog() {
  const [entries, setEntries] = useState(() => activityEntries);

  useEffect(() => {
    const listener = (nextEntries) => setEntries(nextEntries);
    activityListeners.add(listener);
    setEntries(activityEntries);
    return () => {
      activityListeners.delete(listener);
    };
  }, []);

  return entries;
}

export const slugify = (value) =>
  String(value || "product")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const formatMoney = (value) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

export const formatMoneyCompact = (value) => {
  const amount = Number(value) || 0;
  if (Math.abs(amount) >= 1000000) return `$${(amount / 1000000).toFixed(1)}M`;
  if (Math.abs(amount) >= 1000) return `$${(amount / 1000).toFixed(1)}k`;
  return `$${Math.round(amount)}`;
};

export const formatNumber = (value) => new Intl.NumberFormat("en-US").format(Number(value) || 0);

export const formatDate = (value) => {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(date);
};

export const formatDateTime = (value) => {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
};

export const relativeTime = (value) => {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "just now";
  const diff = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(value);
};

export const normalizeOrderStatus = (status) => {
  const value = String(status || "Pending").toLowerCase();
  if (value.includes("cancel") || value.includes("refund")) return "Cancelled";
  if (value.includes("deliver")) return "Delivered";
  if (value.includes("ship") || value.includes("transit")) return "Shipped";
  if (value.includes("process") || value.includes("confirm")) return "Processing";
  if (value.includes("pending") || value.includes("await")) return "Pending";
  return "Pending";
};

export const getProductImage = (product) =>
  product?.thumbnail || product?.images?.[0] || product?.image || "";

export const getOrderCustomerName = (order) => {
  const customer = order?.customer;
  if (typeof customer === "string") return customer;
  const combined = [customer?.firstName, customer?.lastName].filter(Boolean).join(" ");
  return (
    customer?.name ||
    combined ||
    order?.customerName ||
    order?.shippingAddress?.fullName ||
    order?.billingAddress?.fullName ||
    "Guest customer"
  );
};

export const getOrderCustomerEmail = (order) => {
  const customer = order?.customer;
  if (typeof customer === "string") return order?.email || "";
  return customer?.email || order?.email || order?.customerEmail || order?.shippingAddress?.email || "";
};

export const getOrderItemQuantity = (order) =>
  (Array.isArray(order?.items) ? order.items : []).reduce(
    (sum, item) => sum + (Number(item.quantity) || 0),
    0,
  );
