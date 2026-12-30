const mongoose = require('mongoose');
const { Schema } = mongoose;

const storeSettingsSchema = new Schema({
    storeName: {
        type: String,
        default: "UOMO Archive"
    },
    supportEmail: {
        type: String,
        default: "concierge@uomo-archive.com"
    },
    supportPhone: {
        type: String,
        default: ""
    },
    currency: {
        type: String,
        default: "USD"
    },
    freeShippingThreshold: {
        type: Number,
        default: 150
    },
    taxRate: {
        type: Number,
        default: 8.25
    },
    maintenanceMode: {
        type: Boolean,
        default: false
    },
    maintenanceMessage: {
        type: String,
        default: ""
    },
    announcementEnabled: {
        type: Boolean,
        default: true
    },
    announcementText: {
        type: String,
        default: "Complimentary express delivery on orders over $150."
    },
    flashSaleEnabled: {
        type: Boolean,
        default: false
    },
    flashSaleBadge: {
        type: String,
        default: ""
    },
    flashSaleTitle: {
        type: String,
        default: ""
    },
    flashSaleMessage: {
        type: String,
        default: ""
    },
    flashSaleEndsAt: {
        type: Date,
        default: null
    },
    manualBkashNumber: {
        type: String,
        default: "01312-345678"
    },
    manualNagadNumber: {
        type: String,
        default: "01812-345678"
    },
    manualBankName: {
        type: String,
        default: "UOMO Atelier · City Bank"
    },
    manualBankAccountName: {
        type: String,
        default: "UOMO Commerce Ltd."
    },
    manualBankAccountNumber: {
        type: String,
        default: "0123456789012"
    },
    manualPaymentNote: {
        type: String,
        default: "Send the exact order total and include your Order ID in the reference. Our concierge verifies transfers within 1 business day."
    },
    updatedBy: {
        type: Schema.Types.ObjectId,
        ref: "User"
    }
}, { timestamps: true });

module.exports = mongoose.model("StoreSettings", storeSettingsSchema);
