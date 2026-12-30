// require('node:dns').setServers(['1.1.1.1'],['8.8.8.8'])
require('dotenv').config();
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const mongoDb = require('./config/mongoDb');
const { getUploadDir } = require('./config/uploadPath');
const { swaggerUI, specs } = require('./config/swagger');
const authRoute = require('./routes/authRoute');
const userRoute = require('./routes/userRoute');
const adminRoute = require('./routes/adminRoute');
const vendorRoute = require('./routes/vendorRoute');
const { adminMiddleware, vendorMiddleware, userMiddleware } = require('./middlewares/roleMiddleware');

const app = express();

const configuredOrigins = [process.env.CLIENT_URL, process.env.FRONTEND_URL]
    .filter(Boolean)
    .flatMap((value) => String(value).split(','))
    .map((value) => value.trim())
    .filter(Boolean);

const allowedOrigins = [
    ...configuredOrigins,
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
    "https://uomoe-commerce-full-stack.vercel.app",
].filter(Boolean);

app.use(express.json());
app.use(cors({
    origin: function (origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(null, false);
    },
    credentials: true,
}));
const BLOCKED_UPLOAD_EXTENSIONS = /\.(xlsx|xlsm|xls|csv|tsv|ods|numbers)$/i;

const uploadDir = getUploadDir();
try {
    fs.mkdirSync(uploadDir, { recursive: true });
} catch (error) {
    console.error('[ERROR] Unable to prepare upload directory:', error && error.message ? error.message : error);
}

app.use(
    '/uploads',
    (req, res, next) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');

        let decodedPath = req.path || '';
        try {
            decodedPath = decodeURIComponent(decodedPath);
        } catch (error) {
            decodedPath = req.path || '';
        }

        if (BLOCKED_UPLOAD_EXTENSIONS.test(decodedPath)) {
            return res.status(404).json({
                success: false,
                message: 'File not found',
            });
        }

        return next();
    },
    express.static(uploadDir, {
        setHeaders: (res) => {
            res.setHeader('X-Content-Type-Options', 'nosniff');
        },
    })
);

const swaggerEnabled =
    process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true';

if (swaggerEnabled) {
    app.use("/api-docs", swaggerUI.serve, swaggerUI.setup(specs));
}

app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'ok',
        timestamp: new Date().toISOString(),
    });
});

app.use('/api/v1/auth', authRoute)
app.use('/api/v1/user', userRoute)
app.use('/api/v1/admin',adminMiddleware, adminRoute)
app.use('/api/v1/vendor', vendorRoute)

app.use((err, req, res, next) => {
    if (err && (err.name === 'MulterError' || /Invalid file/i.test(String(err.message || '')))) {
        return res.status(400).json({
            success: false,
            message: err.message || 'Invalid file upload',
        });
    }

    console.error('[ERROR]', err && err.message ? err.message : err);
    return res.status(500).json({
        success: false,
        message: 'server error',
    });
});

const port = process.env.PORT || 5000;

const startServer = async () => {
    try {
        await mongoDb();
        app.listen(port, () => {
            console.log(`Server is running on port ${port}`);
        });
    } catch (error) {
        console.error('[ERROR] Failed to start server:', error && error.message ? error.message : error);
        process.exit(1);
    }
};

startServer();
