const User = require("../models/userSchema");

const ALLOWED_PROFILE_FIELDS = [
    "fullName",
    "phone",
    "address",
    "city",
    "postalCode",
    "country"
];

// update profile by user
const updateprofileController = async (req, res) => {
    try {
        if (!req.user || !req.user._id) {
            return res.status(401).json({
                success: false,
                message: "token is missing"
            });
        }

        const userId = req.user._id;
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

        // Email changes require a separate re-verification flow; never silently update email here.
        delete updates.email;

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
