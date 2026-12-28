const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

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

// any authenticated user
const authMiddleware = async (req, res, next) => {
    let decoded = verifyToken(req, res);
    if (!decoded) return;

    // Verify user exists in umo_ecommerce database
    try {
        const User = mongoose.model("User");
        const existingUser = await User.findById(decoded._id);
        if (!existingUser) {
            return res.status(401).json({
                success: false,
                message: "User not found in database",
            });
        }
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Database error during auth check",
        });
    }

    next();
};

// admin
const adminMiddleware = async (req, res, next) => {
    let decoded = verifyToken(req, res);
    if (!decoded) return;

    if (decoded.role !== "admin") {
        return res.status(401).json({
            success: false,
            message: "you are not authorized",
        });
    }
    next();
};

// vendor
let vendorMiddleware = async (req, res, next) => {
    let decoded = verifyToken(req, res);
    if (!decoded) return;

    if (decoded.role !== "vendor" && decoded.role !== "admin") {
        return res.status(401).json({
            success: false,
            message: "you are not authorized",
        });
    }
    next();
};

// user
let userMiddleware = async (req, res, next) => {
    let decoded = verifyToken(req, res);
    if (!decoded) return;

    if (decoded.role !== "user") {
        return res.status(403).json({
            success: false,
            message: "you are not authorized",
        });
    }
    next();
};

module.exports = { authMiddleware, adminMiddleware, vendorMiddleware, userMiddleware };