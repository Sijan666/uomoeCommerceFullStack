const REQUIRED_PAYMENT_ENV_KEYS = [
    "AAMARPAY_STORE_ID",
    "AAMARPAY_SIGNATURE_KEY",
    "AAMARPAY_SUCCESS_URL",
    "AAMARPAY_FAIL_URL",
    "AAMARPAY_CANCEL_URL",
];

const PAYMENT_CURRENCY = "BDT";
const SANDBOX_PAYMENT_URL = "https://sandbox.aamarpay.com/jsonpost.php";
const SANDBOX_VERIFY_URL = "https://sandbox.aamarpay.com/api/v1/trxcheck/request.php";
const LIVE_PAYMENT_URL = "https://secure.aamarpay.com/jsonpost.php";
const LIVE_VERIFY_URL = "https://secure.aamarpay.com/api/v1/trxcheck/request.php";

const DEFAULT_FREE_SHIPPING_THRESHOLD = 150;
const DEFAULT_TAX_RATE = 8.25;
const EXPRESS_FREE_SHIPPING_THRESHOLD = 250;

const roundMoney = (value) => Number((Number(value) || 0).toFixed(2));

const getMissingPaymentEnvKeys = () =>
    REQUIRED_PAYMENT_ENV_KEYS.filter((key) => !String(process.env[key] || "").trim());

const requirePaymentConfig = () => {
    const missingKeys = getMissingPaymentEnvKeys();

    if (missingKeys.length > 0) {
        const error = new Error(
            `Payment configuration is incomplete. Missing environment variables: ${missingKeys.join(", ")}`
        );
        error.code = "PAYMENT_CONFIG_ERROR";
        error.missingKeys = missingKeys;
        throw error;
    }

    return {
        storeId: String(process.env.AAMARPAY_STORE_ID).trim(),
        signatureKey: String(process.env.AAMARPAY_SIGNATURE_KEY).trim(),
        successUrl: String(process.env.AAMARPAY_SUCCESS_URL).trim(),
        failUrl: String(process.env.AAMARPAY_FAIL_URL).trim(),
        cancelUrl: String(process.env.AAMARPAY_CANCEL_URL).trim(),
    };
};

const validateGatewayUrl = (rawUrl) => {
    try {
        const parsedUrl = new URL(String(rawUrl || "").trim());
        if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
            throw new Error("Unsupported protocol");
        }
        return parsedUrl.toString();
    } catch (error) {
        const urlError = new Error("Invalid AamarPay gateway URL configuration");
        urlError.code = "PAYMENT_CONFIG_ERROR";
        throw urlError;
    }
};

const getAamarPayConfig = () => {
    const isLive = process.env.AAMARPAY_IS_LIVE === "true";
    const defaultPaymentUrl = isLive ? LIVE_PAYMENT_URL : SANDBOX_PAYMENT_URL;
    const defaultVerifyUrl = isLive ? LIVE_VERIFY_URL : SANDBOX_VERIFY_URL;

    const paymentUrl = validateGatewayUrl(
        String(process.env.AAMARPAY_PAYMENT_URL || defaultPaymentUrl).trim()
    );
    const verifyUrl = validateGatewayUrl(
        String(process.env.AAMARPAY_VERIFY_URL || defaultVerifyUrl).trim()
    );

    return {
        isLive,
        paymentUrl,
        verifyUrl,
    };
};

const getDeliveryMethodKey = (deliveryMethod) => {
    const value = String(deliveryMethod || "").trim().toLowerCase();

    if (!value) return "standard";
    if (value.includes("pickup") || value.includes("local")) return "pickup";
    if (value.includes("same-day") || value.includes("sameday") || value.includes("concierge")) {
        return "same_day";
    }
    if (value.includes("express") || value.includes("courier")) return "express";
    if (value.includes("free")) return "free";
    if (value.includes("standard") || value.includes("flat")) return "standard";
    return "standard";
};

const calculateShippingCost = ({ subtotal, deliveryMethod, freeShippingThreshold }) => {
    const baseSubtotal = Math.max(0, Number(subtotal) || 0);
    const threshold = Number.isFinite(Number(freeShippingThreshold))
        ? Math.max(0, Number(freeShippingThreshold))
        : DEFAULT_FREE_SHIPPING_THRESHOLD;
    const methodKey = getDeliveryMethodKey(deliveryMethod);

    if (methodKey === "pickup" || methodKey === "free") return 0;

    if (methodKey === "express") {
        return baseSubtotal >= EXPRESS_FREE_SHIPPING_THRESHOLD ? 0 : 15;
    }

    if (methodKey === "same_day") {
        return 25;
    }

    return baseSubtotal >= threshold ? 0 : 10;
};

const computeOrderTotals = ({ subtotal = 0, discount = 0, settings = {}, deliveryMethod = "" }) => {
    const safeSubtotal = roundMoney(Math.max(0, Number(subtotal) || 0));
    const safeDiscount = roundMoney(
        Math.min(Math.max(0, Number(discount) || 0), safeSubtotal)
    );
    const discountedSubtotal = roundMoney(Math.max(0, safeSubtotal - safeDiscount));

    const rawThreshold = settings?.freeShippingThreshold;
    const freeShippingThreshold =
        rawThreshold !== undefined && rawThreshold !== null && Number.isFinite(Number(rawThreshold))
            ? Math.max(0, Number(rawThreshold))
            : DEFAULT_FREE_SHIPPING_THRESHOLD;

    const rawTaxRate = settings?.taxRate;
    const taxRate =
        rawTaxRate !== undefined && rawTaxRate !== null && Number.isFinite(Number(rawTaxRate))
            ? Math.min(Math.max(0, Number(rawTaxRate)), 100)
            : DEFAULT_TAX_RATE;

    const shippingCost = roundMoney(
        calculateShippingCost({
            subtotal: safeSubtotal,
            deliveryMethod,
            freeShippingThreshold,
        })
    );
    const tax = roundMoney((discountedSubtotal * taxRate) / 100);
    const total = roundMoney(Math.max(0, discountedSubtotal + shippingCost + tax));

    return {
        subtotal: safeSubtotal,
        discount: safeDiscount,
        shippingCost,
        tax,
        taxRate,
        total,
    };
};

const makePaymentPayload = (data = {}) => {
    const config = requirePaymentConfig();
    const {
        tran_id,
        total,
        desc,
        cus_name,
        cus_email,
        cus_add1,
        cus_add2,
        cus_city,
        cus_state,
        cus_postcode,
        cus_phone
    } = data;

    const amount = Number(total);
    const safeAmount = Number.isFinite(amount) && amount >= 0 ? amount : 0;

    return {
        store_id: config.storeId,
        tran_id: tran_id,
        success_url: config.successUrl,
        fail_url: config.failUrl,
        cancel_url: config.cancelUrl,
        amount: safeAmount.toFixed(2),
        currency: PAYMENT_CURRENCY,
        signature_key: config.signatureKey,
        desc: desc || "Merchant Registration Payment",
        cus_name: cus_name || "Name",
        cus_email: cus_email || "payer@merchantcusomter.com",
        cus_add1: cus_add1 || "House B-158 Road 22",
        cus_add2: cus_add2 || "Mohakhali DOHS",
        cus_city: cus_city || "Dhaka",
        cus_state: cus_state || "Dhaka",
        cus_postcode: cus_postcode || "1206",
        cus_country: "Bangladesh",
        cus_phone: cus_phone || "+8801704",
        type: "json",
    };
};

module.exports = makePaymentPayload;
module.exports.requirePaymentConfig = requirePaymentConfig;
module.exports.getMissingPaymentEnvKeys = getMissingPaymentEnvKeys;
module.exports.REQUIRED_PAYMENT_ENV_KEYS = REQUIRED_PAYMENT_ENV_KEYS;
module.exports.getAamarPayConfig = getAamarPayConfig;
module.exports.computeOrderTotals = computeOrderTotals;
module.exports.calculateShippingCost = calculateShippingCost;
module.exports.getDeliveryMethodKey = getDeliveryMethodKey;
module.exports.PAYMENT_CURRENCY = PAYMENT_CURRENCY;
module.exports.DEFAULT_FREE_SHIPPING_THRESHOLD = DEFAULT_FREE_SHIPPING_THRESHOLD;
module.exports.DEFAULT_TAX_RATE = DEFAULT_TAX_RATE;
