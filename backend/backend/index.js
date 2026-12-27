// require('node:dns').setServers(['1.1.1.1'],['8.8.8.8'])
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoDb = require('./config/mongoDb');
const { swaggerUI, specs } = require('./config/swagger');
const authRoute = require('./routes/authRoute');
const userRoute = require('./routes/userRoute');
const adminRoute = require('./routes/adminRoute');
const vendorRoute = require('./routes/vendorRoute');
const { adminMiddleware, vendorMiddleware, userMiddleware } = require('./middlewares/roleMiddleware');

const app = express();

mongoDb()

const allowedOrigins = [
    process.env.CLIENT_URL,
    process.env.FRONTEND_URL,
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
        return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
}));
app.use('/uploads', express.static('uploads'));

app.use("/api-docs", swaggerUI.serve, swaggerUI.setup(specs));

app.use('/api/v1/auth', authRoute)
app.use('/api/v1/user', userRoute)
app.use('/api/v1/admin',adminMiddleware, adminRoute)
app.use('/api/v1/vendor', vendorRoute)

const port = process.env.PORT || 5000;

app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
});