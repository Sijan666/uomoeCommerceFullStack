import { api, clearToken, getToken, setToken } from "./api";
import { normalizeUser } from "./mappers";

export async function fetchCurrentUser() {
  const response = await api.get("/auth/me");
  return normalizeUser(response?.data || {});
}

export async function loginRequest(email, password) {
  const response = await api.post(
    "/auth/login",
    { email: String(email || "").trim().toLowerCase(), password },
    { auth: false },
  );
  const token = response?.accessToken || response?.data?.accessToken || "";

  if (!token) {
    throw new Error("Login succeeded but no access token was returned.");
  }

  setToken(token);

  try {
    return await fetchCurrentUser();
  } catch (error) {
    clearToken();
    throw error;
  }
}

export async function registerRequest({ name, email, phone, password }) {
  const response = await api.post(
    "/auth/registration",
    {
      fullName: String(name || "").trim(),
      email: String(email || "").trim().toLowerCase(),
      phone: String(phone || "").trim(),
      password,
      confirmPassword: password,
      terms: true,
    },
    { auth: false },
  );

  return response;
}

export async function verifyEmailRequest(token) {
  const response = await api.post(
    `/auth/verify/${encodeURIComponent(token)}`,
    {},
    { auth: false },
  );
  return response;
}

export async function resendVerificationRequest(email) {
  const response = await api.post(
    `/auth/resendverify/${encodeURIComponent(String(email || "").trim().toLowerCase())}`,
    {},
    { auth: false },
  );
  return response;
}

export async function googleLoginRequest(idTokenOrCredential) {
  const idToken =
    typeof idTokenOrCredential === "string"
      ? idTokenOrCredential
      : idTokenOrCredential?.idToken || idTokenOrCredential?.credential || "";

  if (!idToken) {
    throw new Error("Google sign-in did not return a credential.");
  }

  const response = await api.post("/auth/google", { idToken }, { auth: false });
  const token = response?.accessToken || response?.data?.accessToken || "";

  if (!token) {
    throw new Error("Google login succeeded but no access token was returned.");
  }

  setToken(token);

  try {
    return await fetchCurrentUser();
  } catch (error) {
    clearToken();
    throw error;
  }
}

export async function forgotPasswordRequest(email) {
  const response = await api.post(
    "/auth/forgetpassword",
    { email: String(email || "").trim().toLowerCase() },
    { auth: false },
  );
  return response;
}

export async function resetPasswordRequest(token, newPassword, confirmPassword) {
  const response = await api.post(
    `/auth/resetpassword/${encodeURIComponent(token)}`,
    { newPassword, confirmPassword },
    { auth: false },
  );
  return response;
}

export async function updateProfileRequest(details = {}) {
  const payload = {};

  if (details.name !== undefined) payload.fullName = String(details.name || "").trim();
  if (details.fullName !== undefined) payload.fullName = String(details.fullName || "").trim();
  if (details.email !== undefined) payload.email = String(details.email || "").trim().toLowerCase();
  if (details.phone !== undefined) payload.phone = String(details.phone || "").trim();
  if (details.address !== undefined) payload.address = String(details.address || "").trim();
  if (details.city !== undefined) payload.city = String(details.city || "").trim();
  if (details.postalCode !== undefined) {
    payload.postalCode = String(details.postalCode || "").trim();
  }
  if (details.country !== undefined) payload.country = String(details.country || "").trim();

  const response = await api.post("/user/updateprofile", payload);
  return normalizeUser(response?.data || {});
}

export async function changePasswordRequest(currentPassword, newPassword, confirmPassword) {
  const response = await api.patch("/auth/change-password", {
    currentPassword,
    newPassword,
    confirmPassword: confirmPassword ?? newPassword,
  });
  return response;
}

export const hasStoredToken = () => Boolean(getToken());

export const logoutRequest = () => {
  clearToken();
};
