const crypto = require("crypto");
const User = require("../models/userSchema");
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
const bcrypt = require("bcrypt");
const {
  isEmailConfigured,
  queueVerificationEmail,
  queueForgetPassEmail,
} = require("../utils/emailSender");
const {OAuth2Client} = require("google-auth-library");
const {
  signAccessToken,
  signVerifyToken,
  signResetToken,
  verifyVerifyToken,
  verifyResetToken,
  hashToken,
} = require("../utils/tokenUtils");
const { invalidateUserCache } = require("../middlewares/roleMiddleware");

const RESET_TOKEN_TTL_MS = 5 * 60 * 1000;
const GENERIC_LOGIN_FAILURE_MESSAGE = "Invalid email or password";
const GENERIC_FORGOT_PASSWORD_MESSAGE =
  "If an account with that email exists, a password reset link will be sent shortly.";


// registration
const registrationController = async (req, res) => {
  try {
    const { fullName, email, password, confirmPassword, terms, phone } = req.body;

    if (!fullName || !email || !password || !confirmPassword || !terms) {
      return res.status(400).json({
        success: false,
        message: "please fill all the fields",
      });
    }

    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Use a valid email",
      });
    }

    if (!passwordRegex.test(password)) {
      return res.status(400).json({
        success: false,
        message: "Use a valid password",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Password not matched",
      });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "User already exist",
      });
    }

    const hashPassword = await bcrypt.hash(password, 10);

    const user = await new User({
      email: email.toLowerCase(),
      fullName: fullName,
      phone: phone ? String(phone).trim() : "",
      terms: terms,
      password: hashPassword,
    }).save();

    const token = signVerifyToken(user, "10m");
    const emailQueued = queueVerificationEmail(email, token);

    return res.status(201).json({
      success: true,
      message: emailQueued
        ? "Registration successful. A verification email is being sent. Please check your inbox."
        : "Registration successful, but the verification email could not be sent because email delivery is not configured. Please contact support.",
    });
  } catch (error) {
    console.error("Registration Error: ", error);
    return res.status(500).json({
      success: false,
      message: "server error", 
    });
  }
};


// verify
const verifyController = async (req, res) => {
  try {
    const { token } = req.params;
    
    if (!token) {
      return res.status(400).json({ 
        success: false, 
        message: "token is missing" 
      });
    }

    const decoded = verifyVerifyToken(token);

    await User.findByIdAndUpdate(decoded._id, { isVerified: true });

    return res.status(200).json({
      success: true,
      message: "account verified successfully",
    });
  } catch (error) {
    console.error("Verification Error: ", error);
    
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      return res.status(401).json({ 
        success: false, 
        message: "invalid or expired token" 
      }); 
    }

    return res.status(500).json({
      success: false,
      message: "server error"
    });
  }
};


// login
const loginController = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Please fill all fields",
      });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() }).select('+password');

    if (!existingUser) {
      return res.status(401).json({
        success: false,
        message: GENERIC_LOGIN_FAILURE_MESSAGE,
      });
    }

    const verifyPassword = await bcrypt.compare(password, existingUser.password);

    if (!verifyPassword) {
      return res.status(401).json({
        success: false,
        message: GENERIC_LOGIN_FAILURE_MESSAGE,
      });
    }

    if (!existingUser.isVerified) {
      return res.status(403).json({
        success: false,
        message: "please verify your email first",
      });
    }

    if (existingUser.status !== "active") {
      return res.status(403).json({
        success: false,
        message: "Account is deactivated or banned",
      });
    }

    const accessToken = signAccessToken(existingUser, "30d");
    return res.status(200).json({
      success: true,
      message: "Login Successful",
      data: {
        _id: existingUser._id,
        fullName: existingUser.fullName,
        email: existingUser.email,
        role: existingUser.role,
      },
      accessToken: accessToken
    });
  } catch (error) {
    console.error("Login Error: ", error);
    return res.status(500).json({
      success: false,
      message: "server error",
    });
  }
};


// forget
const forgetPasswordController = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ 
        success: false,
        message: "email is missing" 
      });
    }

    if (!isEmailConfigured()) {
      console.error("[ERROR] Password reset email not sent: email transport is not configured");
      return res.status(503).json({
        success: false,
        message: "Password reset email is currently unavailable. Please try again later.",
      });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() });

    if (existingUser) {
      const forgetPassToken = signResetToken(existingUser, "5m");
      const tokenHash = hashToken(forgetPassToken);
      const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

      await User.updateOne(
        { _id: existingUser._id },
        {
          $set: {
            resetPasswordTokenHash: tokenHash,
            resetPasswordExpires: expiresAt,
          },
        }
      );

      queueForgetPassEmail(email, forgetPassToken);
    }

    return res.status(200).json({
      success: true,
      message: GENERIC_FORGOT_PASSWORD_MESSAGE,
    });
  } catch (error) {
    console.error("Forget Password Error: ", error);
    return res.status(500).json({ 
      success: false, 
      message: "server error" 
    });
  }
};


// reset
const resetPasswordController = async (req, res) => {
  try {
    const { token } = req.params;
    const { newPassword, confirmPassword } = req.body;

    if (!newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Please provide both new password and confirm password"
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Passwords not matched"
      });
    }

    if (!passwordRegex.test(newPassword)) {
      return res.status(400).json({
        success: false,
        message: "Use a valid password"
      });
    }

    const decoded = verifyResetToken(token);
    const tokenHash = hashToken(token);
    const hashPassword = await bcrypt.hash(newPassword, 10);

    const updatedUser = await User.findOneAndUpdate(
      {
        _id: decoded._id,
        resetPasswordTokenHash: tokenHash,
        resetPasswordExpires: { $gt: new Date() },
      },
      {
        $set: {
          password: hashPassword,
          passwordChangedAt: new Date(),
          resetPasswordTokenHash: null,
          resetPasswordExpires: null,
        },
        $inc: { tokenVersion: 1 },
      },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(401).json({
        success: false,
        message: "invalid or expired token"
      });
    }

    invalidateUserCache(decoded._id);

    return res.status(200).json({
      success: true,
      message: "Password updated successfully"
    });

  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        message: "invalid or expired token"
      });
    }

    return res.status(500).json({
      success: false,
      message: "server error"
    });
  }
};


// resend verification email
const resendVerificationController = async (req, res) => {
  try {
    const { email } = req.params;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "email is missing"
      });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() });

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    if (existingUser.isVerified) {
      return res.status(400).json({
        success: false,
        message: "Email is already verified"
      });
    }

    if (!isEmailConfigured()) {
      console.error("[ERROR] Verification email not sent: email transport is not configured");
      return res.status(503).json({
        success: false,
        message: "Verification email is currently unavailable. Please try again later."
      });
    }

    const token = signVerifyToken(existingUser, "10m");
    const emailQueued = queueVerificationEmail(email, token);

    return res.status(200).json({
      success: emailQueued,
      message: emailQueued
        ? "Verification email is being sent. Please check your inbox."
        : "Verification email could not be queued. Please try again later."
    });
  } catch (error) {
    console.error("Resend Verification Error: ", error);
    return res.status(500).json({
      success: false,
      message: "server error"
    });
  }
};


// get current authenticated user
const getMeController = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "User fetched successfully",
      data: user,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "server error",
    });
  }
};

// change password for authenticated user
const changePasswordController = async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Please fill all the fields",
      });
    }

    if (!passwordRegex.test(newPassword)) {
      return res.status(400).json({
        success: false,
        message: "Use a valid password",
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Password not matched",
      });
    }

    const user = await User.findById(req.user._id).select("+password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);

    if (!isCurrentPasswordValid) {
      return res.status(400).json({
        success: false,
        message: "Current password is incorrect",
      });
    }

    const isSamePassword = await bcrypt.compare(newPassword, user.password);

    if (isSamePassword) {
      return res.status(400).json({
        success: false,
        message: "New password must be different from current password",
      });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.passwordChangedAt = new Date();
    user.tokenVersion = (Number(user.tokenVersion) || 0) + 1;
    await user.save();
    invalidateUserCache(user._id);

    return res.status(200).json({
      success: true,
      message: "Password updated successfully",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "server error",
    });
  }
};



// google authentication controller

const googleAuthController = async (req, res) => {
  try {
    const { idToken } = req.body;
    const credential = idToken || req.body.credential;
    if (!credential) {
      return res.status(400).json({ success: false, message: 'ID token missing' });
    }
    const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();

    if (!payload || !payload.email) {
      return res.status(400).json({ success: false, message: 'Google account email is missing' });
    }

    if (payload.email_verified !== true) {
      return res.status(403).json({ success: false, message: 'Google account email is not verified' });
    }

    const email = payload.email.toLowerCase();
    const name = payload.given_name || payload.name || '';
    const googleId = payload.sub;

    let user = await User.findOne({ email });
    if (user) {
      if (user.status !== 'active') {
        return res.status(403).json({ success: false, message: 'Account is deactivated or banned' });
      }
      user.isVerified = true;
      if (!user.googleId) user.googleId = googleId;
      if (user.authProvider !== 'google') user.authProvider = 'google';
      await user.save();
    } else {
      const randomPassword = crypto.randomBytes(32).toString('hex');
      const hashPassword = await bcrypt.hash(randomPassword, 10);
      user = new User({
        fullName: name,
        email,
        password: hashPassword,
        terms: true,
        role: 'user',
        isVerified: true,
        authProvider: 'google',
        googleId,
      });
      await user.save();
    }

    const token = signAccessToken(user, '30d');

    res.status(200).json({
      success: true,
      message: 'Google login successful',
      data: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
      accessToken: token,
    });
  } catch (error) {
    console.error('Google auth error:', error);
    res.status(500).json({ success: false, message: 'Google authentication failed' });
  }
};



module.exports = {
  registrationController,
  loginController,
  verifyController,
  forgetPasswordController,
  resetPasswordController,
  resendVerificationController,
  getMeController,
  changePasswordController,
  googleAuthController,
};
