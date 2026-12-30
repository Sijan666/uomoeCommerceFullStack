const StoreSettings = require('../models/storeSettingsSchema')

const getOrCreateSettings = async () => {
    let settings = await StoreSettings.findOne()

    if (!settings) {
        settings = await StoreSettings.create({})
    }

    return settings
}

// admin: get store settings
const getStoreSettings = async (req, res) => {
    try {
        const settings = await getOrCreateSettings()

        return res.status(200).json({
            success: true,
            message: "Store settings fetched successfully",
            data: settings
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// admin: update store settings
const updateStoreSettings = async (req, res) => {
    try {
        const allowedFields = [
            "storeName",
            "supportEmail",
            "supportPhone",
            "currency",
            "freeShippingThreshold",
            "taxRate",
            "maintenanceMode",
            "maintenanceMessage",
            "announcementEnabled",
            "announcementText",
            "flashSaleEnabled",
            "flashSaleBadge",
            "flashSaleTitle",
            "flashSaleMessage",
            "flashSaleEndsAt",
            "manualBkashNumber",
            "manualNagadNumber",
            "manualBankName",
            "manualBankAccountName",
            "manualBankAccountNumber",
            "manualPaymentNote"
        ]

        const updates = {}

        allowedFields.forEach((field) => {
            if (req.body[field] !== undefined) {
                updates[field] = req.body[field]
            }
        })

        if (updates.freeShippingThreshold !== undefined) {
            const threshold = Number(updates.freeShippingThreshold)
            if (Number.isNaN(threshold) || threshold < 0) {
                return res.status(400).json({
                    success: false,
                    message: "Free shipping threshold cannot be negative"
                })
            }
            updates.freeShippingThreshold = threshold
        }

        if (updates.taxRate !== undefined) {
            const taxRate = Number(updates.taxRate)
            if (Number.isNaN(taxRate) || taxRate < 0 || taxRate > 100) {
                return res.status(400).json({
                    success: false,
                    message: "Tax rate must be between 0 and 100"
                })
            }
            updates.taxRate = taxRate
        }

        if (updates.flashSaleEndsAt !== undefined) {
            if (!updates.flashSaleEndsAt) {
                updates.flashSaleEndsAt = null
            } else {
                const endsAt = new Date(updates.flashSaleEndsAt)
                if (Number.isNaN(endsAt.getTime())) {
                    return res.status(400).json({
                        success: false,
                        message: "Flash sale end date must be valid"
                    })
                }
                updates.flashSaleEndsAt = endsAt
            }
        }

        if (updates.flashSaleEnabled !== undefined) {
            updates.flashSaleEnabled = Boolean(updates.flashSaleEnabled)
        }

        if (!Object.keys(updates).length) {
            return res.status(400).json({
                success: false,
                message: "No valid settings fields provided"
            })
        }

        updates.updatedBy = req.user ? req.user._id : undefined

        const settings = await StoreSettings.findOneAndUpdate(
            {},
            { $set: updates },
            { new: true, upsert: true, setDefaultsOnInsert: true }
        )

        return res.status(200).json({
            success: true,
            message: "Store settings updated successfully",
            data: settings
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

// public: get public store settings
const getPublicStoreSettings = async (req, res) => {
    try {
        const settings = await getOrCreateSettings()

        return res.status(200).json({
            success: true,
            message: "Store settings fetched successfully",
            data: {
                storeName: settings.storeName,
                supportEmail: settings.supportEmail,
                supportPhone: settings.supportPhone,
                currency: settings.currency,
                freeShippingThreshold: settings.freeShippingThreshold,
                taxRate: settings.taxRate,
                maintenanceMode: settings.maintenanceMode,
                maintenanceMessage: settings.maintenanceMessage,
                announcementEnabled: settings.announcementEnabled,
                announcementText: settings.announcementText,
                flashSaleEnabled: settings.flashSaleEnabled,
                flashSaleBadge: settings.flashSaleBadge,
                flashSaleTitle: settings.flashSaleTitle,
                flashSaleMessage: settings.flashSaleMessage,
                flashSaleEndsAt: settings.flashSaleEndsAt,
                manualBkashNumber: settings.manualBkashNumber,
                manualNagadNumber: settings.manualNagadNumber,
                manualBankName: settings.manualBankName,
                manualBankAccountName: settings.manualBankAccountName,
                manualBankAccountNumber: settings.manualBankAccountNumber,
                manualPaymentNote: settings.manualPaymentNote
            }
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "server error",
            error: error.message
        })
    }
}

module.exports = { getStoreSettings, updateStoreSettings, getPublicStoreSettings }
