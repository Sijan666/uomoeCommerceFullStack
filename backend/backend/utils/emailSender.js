const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  service: "gmail",
  port: 587,
  secure: false,
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const getClientUrl = () => {
  const url = process.env.CLIENT_URL || process.env.FRONTEND_URL || "http://localhost:5173";
  return url.replace(/\/+$/, "");
};

async function verificationEmail(email , token) {
  try {
    const verifyUrl = `${getClientUrl()}/verify/${token}`;
    const info = await transporter.sendMail({
      from: `"Sijan" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "Verifying email",
      html: `
        <h3>Hello!</h3>
        <p>Please verify your email by clicking the link below:</p>
        <a href="${verifyUrl}" target="_blank">Click here to verify</a>
      `,
    });
    
    console.log("[INFO] Email sent successfully: ", info.messageId);
    return true;
  } catch (error) {
    console.error("[ERROR] Error sending email: ", error);
    return false;
  }
}

async function forgetPassEmail(email , token) {
  try {
    const resetUrl = `${getClientUrl()}/reset-password/${token}`;
    const info = await transporter.sendMail({
      from: `"Sijan" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "Forget email",
      html: `
        <h3>Hello!</h3>
        <a href="${resetUrl}" target="_blank">Click here to reset your password</a>
      `,
    });
    
    console.log("[INFO] Email sent successfully: ", info.messageId);
    return true;
  } catch (error) {
    console.error("[ERROR] Error sending email: ", error);
    return false;
  }
}


async function notifyAdminEmail(email, name) {
  try {
    const info = await transporter.sendMail({
      from: `"Sijan" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "New Category Approval",
      html: `
        <h3>Hello Admin</h3>
        <p>A new category <b>${name}</b> has been created.</p>
      `,
    });
    
    console.log("[INFO] Email sent successfully: ", info.messageId);
    return true;
  } catch (error) {
    console.error("[ERROR] Error sending email: ", error);
    return false;
  }
}

async function subCatAdminEmail(email, name) {
  try {
    const info = await transporter.sendMail({
      from: `"Sijan" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "New Category Approval",
      html: `
        <h3>Hello Admin</h3>
        <p>A new sub category <b>${name}</b> has been created.</p>
      `,
    });
    
    console.log("[INFO] Email sent successfully: ", info.messageId);
    return true;
  } catch (error) {
    console.error("[ERROR] Error sending email: ", error);
    return false;
  }
}

module.exports = { verificationEmail, forgetPassEmail, notifyAdminEmail ,subCatAdminEmail};