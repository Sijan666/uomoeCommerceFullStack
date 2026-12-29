const mongoose = require("mongoose");
const User = require("../models/userSchema");
const { verifyAccessToken } = require("../utils/tokenUtils");

const USER_CACHE_TTL_MS = 30 * 1000;
const USER_CACHE_MAX_ENTRIES = 500;
const userCache = new Map();

const toCacheKey = (userId) => String(userId);

const getCachedUser = (userId) => {
    const key = toCacheKey(userId);
    const entry = userCache.get(key);
    if (!entry) return null;

    if (entry.expiresAt <= Date.now()) {
        userCache.delete(key);
        return null;
    }

    // Refresh recency so active sessions survive eviction pressure.
    userCache.delete(key);
    userCache.set(key, entry);
    return entry.user;
};

const setCachedUser = (userId, user) => {
    const key = toCacheKey(userId);

    if (userCache.has(key)) {
        userCache.delete(key);
    } else if (userCache.size >= USER_CACHE_MAX_ENTRIES) {
        const oldestKey = userCache.keys().next().value;
        if (oldestKey !== undefined) userCache.delete(oldestKey);
    }

    userCache.set(key, {
        user,
        expiresAt: Date.now() + USER_CACHE_TTL_MS,
    });
};

const invalidateUserCache = (userId) => {
    if (userId === undefined || userId === null) return;
    userCache.delete(toCacheKey(userId));
};

const loadUser = async (userId) => {
    if (!userId || !mongoose.isValidObjectId(userId)) return null;

    // Always read fresh auth state so deactivation, bans, and password changes apply immediately.
    return User.findById(userId)
        .select("_id role email isVerified status tokenVersion passwordChangedAt")
        .lean();
};

// verify token helper
const verifyToken = (req, res) => {
    let authorizationToken = req.headers.authorization;

    if (!authorizationToken) {
        return res.status(419).json({
            success: false,
            message: "token is missing or expired",
        });
    }

    let token = authorizationToken.split(" ")[1];

    try {
        const decoded = verifyAccessToken(token);
        const userId = decoded._id;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized: invalid token payload",
            });
        }
        req.user = { _id: userId, ...decoded };
        return decoded;
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "invalid or expired token",
        });
    }
};

const isTokenVersionValid = (decoded, user) => {
    if (decoded.tokenVersion !== undefined) {
        return Number(decoded.tokenVersion) === Number(user.tokenVersion || 0);
    }
    if (user.passwordChangedAt) {
        const issuedAtMs = Number(decoded.iat) * 1000;
        if (!Number.isFinite(issuedAtMs)) return false;
        return issuedAtMs >= new Date(user.passwordChangedAt).getTime();
    }
    return true;
};

const authorize = (allowedRoles, forbiddenStatus) => async (req, res, next) => {
    const decoded = verifyToken(req, res);
    if (!decoded) return;

    try {
        const existingUser = await loadUser(req.user._id);

        if (!existingUser) {
            return res.status(401).json({
                success: false,
                message: "User not found in database",
            });
        }

        if (existingUser.status !== "active") {
            return res.status(403).json({
                success: false,
                message: "Account is deactivated or banned",
            });
        }

        if (!isTokenVersionValid(decoded, existingUser)) {
            return res.status(401).json({
                success: false,
                message: "invalid or expired token",
            });
        }

        if (!allowedRoles.includes(existingUser.role)) {
            return res.status(forbiddenStatus).json({
                success: false,
                message: "you are not authorized",
            });
        }

        req.user = {
            ...req.user,
            role: existingUser.role,
            email: existingUser.email,
            isVerified: existingUser.isVerified,
        };

        next();
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Database error during auth check",
        });
    }
};

const optionalAuth = async (req, res, next) => {
    try {
        const authorizationToken = req.headers.authorization;
        if (!authorizationToken) return next();

        const token = String(authorizationToken).split(" ")[1];
        if (!token) return next();

        const decoded = verifyAccessToken(token);
        if (!decoded._id) return next();

        const existingUser = await loadUser(decoded._id);
        if (!existingUser || existingUser.status !== "active") return next();
        if (!isTokenVersionValid(decoded, existingUser)) return next();

        req.user = {
            _id: decoded._id,
            ...decoded,
            role: existingUser.role,
            email: existingUser.email,
            isVerified: existingUser.isVerified,
        };
        return next();
    } catch (error) {
        return next();
    }
};

// any authenticated user
const authMiddleware = authorize(["user", "vendor", "admin"], 403);

// admin
const adminMiddleware = authorize(["admin"], 401);

// vendor
const vendorMiddleware = authorize(["vendor", "admin"], 401);

// user
const userMiddleware = authorize(["user"], 403);

module.exports = {
    authMiddleware,
    adminMiddleware,
    vendorMiddleware,
    userMiddleware,
    optionalAuth,
    invalidateUserCache,
};
