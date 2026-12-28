const rawApiBaseUrl = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1";
const rawAssetBaseUrl = import.meta.env.VITE_ASSET_BASE_URL || "http://localhost:5000";

export const API_BASE_URL = rawApiBaseUrl.replace(/\/+$/, "");
export const ASSET_BASE_URL = rawAssetBaseUrl.replace(/\/+$/, "");
export const TOKEN_KEY = "uomo_auth_token";
export const AUTH_EXPIRED_EVENT = "uomo-auth-expired";

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export const getToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
};

export const setToken = (token) => {
  if (!token) {
    clearToken();
    return;
  }

  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Ignore storage access errors.
  }
};

export const clearToken = () => {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage access errors.
  }
};

export const getAssetUrl = (path) => {
  if (!path) return "";
  const value = String(path).replace(/\\/g, "/");
  if (/^(https?:|data:|blob:)/i.test(value)) return value;
  if (value.startsWith("/")) return `${ASSET_BASE_URL}${value}`;
  return `${ASSET_BASE_URL}/${value}`;
};

export const buildQuery = (params = {}) => {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    if (Array.isArray(value)) {
      value.forEach((entry) => {
        if (entry !== undefined && entry !== null && entry !== "") {
          query.append(key, String(entry));
        }
      });
      return;
    }
    query.append(key, String(value));
  });

  const queryString = query.toString();
  return queryString ? `?${queryString}` : "";
};

const parseResponseBody = async (response) => {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return response.json().catch(() => null);
  }

  const text = await response.text().catch(() => "");
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

export const apiRequest = async (path, options = {}) => {
  const {
    method = "GET",
    body,
    headers = {},
    auth = true,
    signal,
    responseType = "json",
    timeout = 20000,
  } = options;

  const token = getToken();
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const requestHeaders = {
    Accept: "application/json",
    ...headers,
  };

  if (body !== undefined && body !== null && !isFormData) {
    requestHeaders["Content-Type"] = requestHeaders["Content-Type"] || "application/json";
  }

  if (auth && token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  const url = path.startsWith("http") ? path : `${API_BASE_URL}${path}`;
  const requestBody =
    body === undefined || body === null || isFormData ? body : JSON.stringify(body);

  const controller = new AbortController();
  let timeoutId;
  let handleExternalAbort;
  let timedOut = false;

  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      handleExternalAbort = () => controller.abort();
      signal.addEventListener("abort", handleExternalAbort);
    }
  }

  if (Number(timeout) > 0) {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, Number(timeout));
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: requestBody,
      signal: controller.signal,
    });
  } catch (error) {
    if (error && error.name === "AbortError") {
      throw new ApiError(
        timedOut
          ? "The request timed out. Please check your connection and try again."
          : "The request was cancelled.",
        0,
        null,
      );
    }
    throw error;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    if (signal && handleExternalAbort) {
      signal.removeEventListener("abort", handleExternalAbort);
    }
  }

  const data =
    responseType === "blob" && response.ok
      ? await response.blob()
      : await parseResponseBody(response);

  if (!response.ok) {
    if (response.status === 401 && auth && token) {
      clearToken();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
      }
    }

    const message =
      (data && typeof data === "object" && (data.message || data.error)) ||
      (typeof data === "string" && data) ||
      `Request failed with status ${response.status}`;

    throw new ApiError(message, response.status, data);
  }

  return data;
};

export const api = {
  get: (path, options = {}) => apiRequest(path, { ...options, method: "GET" }),
  post: (path, body, options = {}) => apiRequest(path, { ...options, method: "POST", body }),
  put: (path, body, options = {}) => apiRequest(path, { ...options, method: "PUT", body }),
  patch: (path, body, options = {}) => apiRequest(path, { ...options, method: "PATCH", body }),
  delete: (path, options = {}) => apiRequest(path, { ...options, method: "DELETE" }),
};

export const getErrorMessage = (error, fallback = "Something went wrong. Please try again.") => {
  if (!error) return fallback;
  return error.message || fallback;
};
