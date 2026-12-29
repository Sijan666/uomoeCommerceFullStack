const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const TOKEN_TYPES = {
    ACCESS: "access",
    VERIFY: "verify",
    RESET: "reset",
};

const getAccessSecret = () => process.env.JWT_SECRET_ACCESS;

const deriveScopedSecret = (label) => {
    const baseSecret = process.env.JWT_SECRET_ACCESS;
    if (!baseSecret) {
        throw new Error("JWT_SECRET_ACCESS is not configured");
    }
    return crypto.createHmac("sha256", baseSecret).update(label).digest("hex");
};

const getVerifySecret = () => process.env.JWT_VERIFY_SECRET || deriveScopedSecret("verify");
const getResetSecret = () => process.env.JWT_RESET_SECRET || deriveScopedSecret("reset");

const buildPayload = (user, type) => ({
    _id: user._id,
    email: user.email,
    role: user.role,
    type,
    tokenVersion: Number(user.tokenVersion) || 0,
});

const assertTokenType = (decoded, expectedType) => {
    if (!decoded || typeof decoded !== "object") {
        const error = new Error("Invalid token payload");
        error.name = "JsonWebTokenError";
        throw error;
    }
    if (decoded.type !== expectedType) {
        const error = new Error("Invalid token type");
        error.name = "JsonWebTokenError";
        throw error;
    }
    return decoded;
};

const signAccessToken = (user, expiresIn = "30d") =>
    jwt.sign(buildPayload(user, TOKEN_TYPES.ACCESS), getAccessSecret(), { expiresIn });

const signVerifyToken = (user, expiresIn = "10m") =>
    jwt.sign(buildPayload(user, TOKEN_TYPES.VERIFY), getVerifySecret(), { expiresIn });

const signResetToken = (user, expiresIn = "5m") =>
    jwt.sign(buildPayload(user, TOKEN_TYPES.RESET), getResetSecret(), { expiresIn });

const verifyAccessToken = (token) =>
    assertTokenType(jwt.verify(token, getAccessSecret()), TOKEN_TYPES.ACCESS);

const verifyVerifyToken = (token) =>
    assertTokenType(jwt.verify(token, getVerifySecret()), TOKEN_TYPES.VERIFY);

const verifyResetToken = (token) =>
    assertTokenType(jwt.verify(token, getResetSecret()), TOKEN_TYPES.RESET);

const hashToken = (token) =>
    crypto.createHash("sha256").update(String(token || "")).digest("hex");

module.exports = {
    TOKEN_TYPES,
    signAccessToken,
    signVerifyToken,
    signResetToken,
    verifyAccessToken,
    verifyVerifyToken,
    verifyResetToken,
    hashToken,
};
