import { api } from "./api";
import { normalizeOrder } from "./mappers";

export async function fetchUserOrders() {
  const response = await api.get("/user/orders");
  return (Array.isArray(response?.data) ? response.data : []).map(normalizeOrder);
}

export async function fetchUserOrder(orderId) {
  const response = await api.get(`/user/orders/${encodeURIComponent(orderId)}`);
  return normalizeOrder(response?.data || response?.order || {});
}

export async function cancelUserOrder(orderId) {
  const response = await api.patch(`/user/orders/${encodeURIComponent(orderId)}/cancel`, {});
  return normalizeOrder(response?.data || response?.order || {});
}

export async function createPayment(payload = {}) {
  const response = await api.post("/user/payment", payload);
  const order = response?.order ? normalizeOrder(response.order) : null;

  return {
    paymentUrl: response?.payment_url || "",
    order,
    demoPayment: Boolean(response?.demoPayment),
    message: response?.message || "",
    raw: response,
  };
}

export async function completeDemoPayment(tranId, outcome) {
  const response = await api.post(
    `/user/payment/demo/${encodeURIComponent(tranId)}`,
    { outcome },
  );
  const order = response?.order ? normalizeOrder(response.order) : null;

  return {
    success: Boolean(response?.success),
    message: response?.message || "",
    order,
    raw: response,
  };
}

export async function verifyPayment(tranId, ownerId) {
  const response = await api.get(
    `/user/payment/verify/${encodeURIComponent(tranId)}/${encodeURIComponent(ownerId)}`,
  );

  return {
    message: response?.message || "Payment verified",
    order: normalizeOrder(response?.order || response?.data || {}),
    raw: response,
  };
}

export async function retryOrderPayment(orderId, payload = {}) {
  const response = await api.post(
    `/user/retry-payment/${encodeURIComponent(orderId)}`,
    payload,
  );

  return {
    paymentUrl: response?.payment_url || "",
    order: normalizeOrder(response?.order || {}),
    raw: response,
  };
}

export async function reorderOrder(orderId) {
  return api.post("/user/reorder", { orderId });
}
