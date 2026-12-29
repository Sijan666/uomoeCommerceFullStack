const mongoose = require('mongoose');

const DEFAULT_DATABASE_NAME = 'uomo_ecommerce';

const getDatabaseName = () => {
    const configuredName = process.env.MONGODB_DBNAME || process.env.MONGODB_DB_NAME || DEFAULT_DATABASE_NAME;
    const resolvedName = String(configuredName).trim();
    if (resolvedName !== DEFAULT_DATABASE_NAME) {
        console.warn('[WARN] Configured database name is not uomo_ecommerce; enforcing uomo_ecommerce');
        return DEFAULT_DATABASE_NAME;
    }
    return resolvedName;
};

const mongoDb = async () => {
    const dbName = getDatabaseName();

    await mongoose.connect(
        `mongodb+srv://${process.env.MONGODB_USERNAME}:${process.env.MONGODB_PASSWORD}@cluster0.nzekssh.mongodb.net/${dbName}?appName=Cluster0`,
        { dbName }
    );

    console.log("[INFO] Connected to MongoDB database:", mongoose.connection.name);
};

module.exports = mongoDb;
