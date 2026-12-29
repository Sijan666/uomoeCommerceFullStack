const nodemailer = require("nodemailer");

const SMTP_TIMEOUTS = {
  connectionTimeout: 5000,
  greetingTimeout: 5000,
  socketTimeout: 8000,
};
const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";
const BREVO_TIMEOUT_MS = 8000;
const FROM_NAME = String(process.env.EMAIL_FROM_NAME || "Sijan").trim() || "Sijan";

let transporter = null;

const getBrevoApiKey = () => String(process.env.BREVO_API_KEY || "").trim();
const getSenderEmail = () =>
  String(process.env.BREVO_SENDER_EMAIL || process.env.EMAIL_USER || "").trim();
const isBrevoEnabled = () => Boolean(getBrevoApiKey());
const isSmtpConfigured = () =>
  Boolean(String(process.env.EMAIL_USER || "").trim() && String(process.env.EMAIL_PASS || "").trim());

const isEmailConfigured = () => {
  if (!getSenderEmail()) return false;
  return isBrevoEnabled() ? true : isSmtpConfigured();
};

const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      port: 587,
      secure: false,
      ...SMTP_TIMEOUTS,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
  }
  return transporter;
};

const getClientUrl = () => {
  const url = process.env.CLIENT_URL || process.env.FRONTEND_URL || "http://localhost:5173";
  return url.replace(/\/+$/, "");
};

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const sendViaBrevo = async ({ to, subject, html, text }) => {
  if (typeof fetch !== "function") {
    throw new Error("Global fetch is unavailable for Brevo API delivery");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), BREVO_TIMEOUT_MS);

  try {
    const response = await fetch(BREVO_API_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": getBrevoApiKey(),
      },
      body: JSON.stringify({
        sender: {
          email: getSenderEmail(),
          name: FROM_NAME,
        },
        to: [{ email: to }],
        subject,
        htmlContent: html,
        ...(text ? { textContent: text } : {}),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = "";
      try {
        const payload = await response.json();
        detail = payload && payload.message ? `: ${payload.message}` : "";
      } catch (parseError) {
        detail = "";
      }
      throw new Error(`Brevo API responded with HTTP ${response.status}${detail}`);
    }

    return true;
  } finally {
    clearTimeout(timeoutId);
  }
};

const dispatchEmail = async ({ to, subject, html, text }) => {
  if (!to) {
    console.error("[ERROR] Email dispatch skipped: recipient is missing");
    return false;
  }

  if (!isEmailConfigured()) {
    console.error("[ERROR] Email dispatch skipped: email transport is not configured");
    return false;
  }

  const senderEmail = getSenderEmail();

  try {
    if (isBrevoEnabled()) {
      await sendViaBrevo({ to, subject, html, text });
      console.log("[INFO] Email dispatched via Brevo API");
      return true;
    }

    const info = await getTransporter().sendMail({
      from: `"${FROM_NAME}" <${senderEmail}>`,
      to,
      subject,
      html,
      ...(text ? { text } : {}),
    });

    console.log("[INFO] Email dispatched via SMTP:", info && info.messageId ? info.messageId : "queued");
    return true;
  } catch (error) {
    const errorName = (error && (error.code || error.name)) || "Error";
    const errorMessage = error && error.message ? error.message : String(error);
    console.error("[ERROR] Email dispatch failed:", errorName, errorMessage);
    return false;
  }
};

async function verificationEmail(email, token) {
  const verifyUrl = `${getClientUrl()}/verify/${token}`;
  return dispatchEmail({
    to: email,
    subject: "Verifying email",
    html: `
      <h3>Hello!</h3>
      <p>Please verify your email by clicking the link below:</p>
      <a href="${verifyUrl}" target="_blank">Click here to verify</a>
    `,
  });
}

async function forgetPassEmail(email, token) {
  const resetUrl = `${getClientUrl()}/reset-password/${token}`;
  return dispatchEmail({
    to: email,
    subject: "Forget email",
    html: `
      <h3>Hello!</h3>
      <a href="${resetUrl}" target="_blank">Click here to reset your password</a>
    `,
  });
}

async function notifyAdminEmail(email, name) {
  return dispatchEmail({
    to: email,
    subject: "New Category Approval",
    html: `
      <h3>Hello Admin</h3>
      <p>A new category <b>${escapeHtml(name)}</b> has been created.</p>
    `,
  });
}

async function subCatAdminEmail(email, name) {
  return dispatchEmail({
    to: email,
    subject: "New Category Approval",
    html: `
      <h3>Hello Admin</h3>
      <p>A new sub category <b>${escapeHtml(name)}</b> has been created.</p>
    `,
  });
}

async function orderConfirmationEmail(email, order = {}) {
  const orderLabel = order.tran_id || (order._id ? String(order._id) : "");
  const amount = Number(order.amount || 0).toFixed(2);
  return dispatchEmail({
    to: email,
    subject: "Order confirmation",
    html: `
      <h3>Thank you for your order</h3>
      <p>Your payment has been confirmed.</p>
      <p>Order reference: <b>${escapeHtml(orderLabel)}</b></p>
      <p>Total: <b>${escapeHtml(amount)}</b></p>
    `,
  });
}

const queueEmail = (context, task) => {
  if (!isEmailConfigured()) {
    console.error(`[ERROR] ${context} email not sent: email transport is not configured`);
    return false;
  }

  Promise.resolve()
    .then(task)
    .then((sent) => {
      if (!sent) {
        console.error(`[ERROR] ${context} email was not delivered`);
      }
    })
    .catch((error) => {
      const errorMessage = error && error.message ? error.message : String(error);
      console.error(`[ERROR] ${context} email failed:`, errorMessage);
    });

  return true;
};

const queueVerificationEmail = (email, token) =>
  queueEmail("Verification", () => verificationEmail(email, token));

const queueForgetPassEmail = (email, token) =>
  queueEmail("Password reset", () => forgetPassEmail(email, token));

const queueNotifyAdminEmail = (email, name) =>
  queueEmail("Admin notification", () => notifyAdminEmail(email, name));

const queueSubCatAdminEmail = (email, name) =>
  queueEmail("Admin notification", () => subCatAdminEmail(email, name));

const queueOrderConfirmationEmail = (email, order) =>
  queueEmail("Order confirmation", () => orderConfirmationEmail(email, order));

module.exports = {
  verificationEmail,
  forgetPassEmail,
  notifyAdminEmail,
  subCatAdminEmail,
  orderConfirmationEmail,
  queueVerificationEmail,
  queueForgetPassEmail,
  queueNotifyAdminEmail,
  queueSubCatAdminEmail,
  queueOrderConfirmationEmail,
  isEmailConfigured,
};
