const express = require("express");
const router = express.Router();
const { registrationController, loginController, verifyController, forgetPasswordController, resetPasswordController, resendVerificationController, getMeController, changePasswordController, googleAuthController } = require("../controllers/authControllers");
const { authMiddleware } = require("../middlewares/roleMiddleware");
const { authLimiter, loginLimiter, passwordResetLimiter } = require("../middlewares/rateLimiter");

/**
 * @swagger
 * tags:
 *   name: Auth
 *   description: authentication routes
 */

/**
 * @swagger
 * /api/v1/auth/registration:
 *   post:
 *     summary: register a new user
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               fullName:
 *                 type: string
 *               email:
 *                 type: string
 *               password:
 *                 type: string
 *               confirmPassword:
 *                 type: string
 *               terms:
 *                 type: boolean
 *     responses:
 *       201:
 *         description: registration successful
 */
router.post("/registration", authLimiter, registrationController);

/**
 * @swagger
 * /api/v1/auth/login:
 *   post:
 *     summary: login user
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: login successful
 */
router.post("/login", loginLimiter, loginController);

/**
 * @swagger
 * /api/v1/auth/verify/{token}:
 *   post:
 *     summary: verify email token
 *     tags: [Auth]
 *     security: []
 *     parameters:
 *       - in: path
 *         name: token
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: account verified
 */
router.post("/verify/:token", authLimiter, verifyController);

/**
 * @swagger
 * /api/v1/auth/forgetpassword:
 *   post:
 *     summary: request forget password email
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *     responses:
 *       200:
 *         description: email sent
 */
router.post("/forgetpassword", passwordResetLimiter, forgetPasswordController);

/**
 * @swagger
 * /api/v1/auth/resetpassword/{token}:
 *   post:
 *     summary: reset password
 *     tags: [Auth]
 *     security: []
 *     parameters:
 *       - in: path
 *         name: token
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               newPassword:
 *                 type: string
 *               confirmPassword:
 *                 type: string
 *     responses:
 *       200:
 *         description: password reset successful
 */
router.post("/resetpassword/:token", passwordResetLimiter, resetPasswordController);

/**
 * @swagger
 * /api/v1/auth/resendverify/{email}:
 *   post:
 *     summary: resend verification email
 *     tags: [Auth]
 *     security: []
 *     parameters:
 *       - in: path
 *         name: email
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: verification email sent
 *       400:
 *         description: email already verified
 *       404:
 *         description: user not found
 */
router.post("/resendverify/:email", passwordResetLimiter, resendVerificationController);

/**
 * @swagger
 * /api/v1/auth/me:
 *   get:
 *     summary: get current logged in user
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: current user fetched
 *       401:
 *         description: unauthorized
 */
router.get("/me", authMiddleware, getMeController);

/**
 * @swagger
 * /api/v1/auth/change-password:
 *   patch:
 *     summary: change password for logged in user
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               currentPassword:
 *                 type: string
 *               newPassword:
 *                 type: string
 *               confirmPassword:
 *                 type: string
 *     responses:
 *       200:
 *         description: password updated
 *       400:
 *         description: validation error
 */
router.patch("/change-password", authMiddleware, changePasswordController);

router.post("/google", loginLimiter, googleAuthController);
module.exports = router;