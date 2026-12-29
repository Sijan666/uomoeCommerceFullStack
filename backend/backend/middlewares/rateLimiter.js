const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_MAX_REQUESTS = 30;

const createRateLimiter = ({
    windowMs = DEFAULT_WINDOW_MS,
    max = DEFAULT_MAX_REQUESTS,
    message = "Too many requests. Please try again later.",
} = {}) => {
    const hits = new Map();

    const cleanup = () => {
        const now = Date.now();
        for (const [key, entry] of hits.entries()) {
            if (entry.resetAt <= now) {
                hits.delete(key);
            }
        }
    };

    const timer = setInterval(cleanup, Math.min(windowMs, 60 * 1000));
    if (typeof timer.unref === "function") {
        timer.unref();
    }

    return (req, res, next) => {
        if (hits.size > 5000) {
            cleanup();
        }

        const key = req.ip || req.socket?.remoteAddress || "unknown";
        const now = Date.now();
        let entry = hits.get(key);

        if (!entry || entry.resetAt <= now) {
            entry = { count: 0, resetAt: now + windowMs };
            hits.set(key, entry);
        }

        entry.count += 1;

        if (entry.count > max) {
            res.setHeader("Retry-After", String(Math.max(1, Math.ceil((entry.resetAt - now) / 1000))));
            return res.status(429).json({
                success: false,
                message,
            });
        }

        return next();
    };
};

const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: "Too many authentication attempts. Please try again later.",
});

const loginLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: "Too many login attempts. Please try again later.",
});

const passwordResetLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: "Too many password reset requests. Please try again later.",
});

const publicWriteLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 30,
    message: "Too many requests. Please try again later.",
});

module.exports = {
    createRateLimiter,
    authLimiter,
    loginLimiter,
    passwordResetLimiter,
    publicWriteLimiter,
};
