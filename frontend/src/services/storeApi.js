import { api } from "./api";
import { DEFAULT_STORE_SETTINGS, normalizeStoreSettings } from "./mappers";

export { DEFAULT_STORE_SETTINGS };

export async function fetchStoreSettings() {
  const response = await api.get("/user/store-settings", { auth: false });
  return normalizeStoreSettings(response?.data || {});
}

export async function subscribeNewsletter(email) {
  const response = await api.post(
    "/user/newsletter",
    { email: String(email || "").trim().toLowerCase() },
    { auth: false },
  );
  return response;
}

export async function fetchPublicSettings() {
  return fetchStoreSettings();
}
