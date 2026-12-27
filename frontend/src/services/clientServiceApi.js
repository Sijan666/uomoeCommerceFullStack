import { api } from "./api";

export const normalizeBoutique = (boutique = {}) => ({
  id: boutique._id || boutique.id || "",
  _id: boutique._id || boutique.id || "",
  name: boutique.name || "",
  city: boutique.city || "",
  region: String(boutique.region || boutique.city || "").toUpperCase(),
  address: boutique.address || "",
  hours: boutique.hours || "",
  email: String(boutique.email || "").toLowerCase(),
  flagship: Boolean(boutique.flagship),
  coordinates: boutique.coordinates || "",
  status: boutique.status || "active",
});

export async function fetchBoutiques() {
  const response = await api.get("/user/boutiques", { auth: false });
  const list = Array.isArray(response?.data) ? response.data : [];
  return list.map(normalizeBoutique).filter((boutique) => boutique.id && boutique.name);
}

export async function submitContactInquiry(payload = {}) {
  const response = await api.post(
    "/user/contact-inquiries",
    {
      name: String(payload.name || "").trim(),
      email: String(payload.email || "").trim().toLowerCase(),
      phone: String(payload.phone || "").trim(),
      topic: String(payload.topic || "General Inquiry").trim(),
      message: String(payload.message || "").trim(),
    },
    { auth: false },
  );
  const inquiry = response?.data || {};

  return {
    ...inquiry,
    id: inquiry._id || inquiry.id || "",
    reference: inquiry.reference || "",
    email: String(inquiry.email || payload.email || "").toLowerCase(),
  };
}

export async function submitAppointment(payload = {}) {
  const response = await api.post(
    "/user/appointments",
    {
      boutiqueId: String(payload.boutiqueId || "").trim(),
      name: String(payload.name || "").trim(),
      email: String(payload.email || "").trim().toLowerCase(),
      date: String(payload.date || "").trim(),
    },
    { auth: false },
  );
  const appointment = response?.data || {};

  return {
    ...appointment,
    id: appointment._id || appointment.id || "",
    reference: appointment.reference || "",
    boutique: appointment.boutique
      ? normalizeBoutique(appointment.boutique)
      : null,
  };
}
