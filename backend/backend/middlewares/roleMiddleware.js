const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/userSchema");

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

    const cached = getCachedUser(userId);
    if (cached) return cached;

    const user = await User.findById(userId)
        .select("_id role email isVerified")
        .lean();

    if (!user) {
        invalidateUserCache(userId);
        return null;
    }

    setCachedUser(userId, user);
    return user;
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
        const decoded = jwt.verify(token, process.env.JWT_SECRET_ACCESS);
        // Normalize: accept _id, id, or userId from the decoded JWT payload
        let userId = decoded._id || decoded.id || decoded.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized: invalid token payload",
            });
        }
        // Attach the normalized userId and the full decoded payload
        req.user = { _id: userId, ...decoded };
        return decoded;
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "invalid or expired token",
        });
    }
};

const authorize = (allowedRoles, forbiddenStatus) => async (req, res, next) => {
    let decoded = verifyToken(req, res);
    if (!decoded) return;

    try {
        const existingUser = await loadUser(req.user._id);

        if (!existingUser) {
            return res.status(401).json({
                success: false,
                message: "User not found in database",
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
    invalidateUserCache,
};
