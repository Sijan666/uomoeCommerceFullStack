const REQUIRED_PAYMENT_ENV_KEYS = [
    "AAMARPAY_STORE_ID",
    "AAMARPAY_SIGNATURE_KEY",
    "AAMARPAY_SUCCESS_URL",
    "AAMARPAY_FAIL_URL",
    "AAMARPAY_CANCEL_URL",
];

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
        currency: "BDT",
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
