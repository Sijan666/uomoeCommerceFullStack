const mongoose = require("mongoose");
const { Schema } = mongoose;

const contactInquirySchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 160,
    },
    phone: {
      type: String,
      default: "",
      trim: true,
      maxlength: 40,
    },
    topic: {
      type: String,
      enum: [
        "Order & Shipping",
        "Private Styling",
        "Press & Wholesale",
        "General Inquiry",
      ],
      default: "General Inquiry",
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    status: {
      type: String,
      enum: ["new", "in_progress", "resolved"],
      default: "new",
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model("ContactInquiry", contactInquirySchema);
