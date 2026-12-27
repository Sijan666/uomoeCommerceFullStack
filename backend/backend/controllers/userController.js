const jwt = require("jsonwebtoken");
const User = require("../models/userSchema");

const ALLOWED_PROFILE_FIELDS = [
    "fullName",
    "email",
    "phone",
    "address",
    "city",
    "postalCode",
    "country"
];

// update profile by user
const updateprofileController = async (req, res) => {
    try {
        let userId;

        if (req.user && req.user._id) {
            userId = req.user._id;
        } else if (req.headers.authorization) {
            let token = req.headers.authorization.split(" ")[1];
            const decoded = jwt.verify(token, process.env.JWT_SECRET_ACCESS);
            userId = decoded._id;
        } else {
            return res.status(401).json({
                success: false,
                message: "token is missing"
            });
        }

        const existingUser = await User.findById(userId);

        if (!existingUser) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const updates = {};

        ALLOWED_PROFILE_FIELDS.forEach((field) => {
            if (req.body[field] !== undefined) {
                updates[field] = typeof req.body[field] === "string"
                    ? req.body[field].trim()
                    : req.body[field];
            }
        });

        if (updates.email !== undefined) {
            const normalizedEmail = String(updates.email).toLowerCase();

            if (!normalizedEmail) {
                return res.status(400).json({
                    success: false,
                    message: "Email is required"
                });
            }

            const duplicateEmail = await User.findOne({
                email: normalizedEmail,
                _id: { $ne: userId }
            });

            if (duplicateEmail) {
                return res.status(409).json({
                    success: false,
                    message: "That email address is already associated with another account"
                });
            }

            updates.email = normalizedEmail;
        }

        if (!Object.keys(updates).length) {
            return res.status(400).json({
                success: false,
                message: "No valid profile fields provided"
            });
        }

        let updatedUser = await User.findByIdAndUpdate(userId, updates, {
            new: true,
            runValidators: true
        });

        return res.status(200).json({
            success: true,
            message: "profile updated successfully",
            data: updatedUser
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error"
        });
    }
};

module.exports = { updateprofileController };
