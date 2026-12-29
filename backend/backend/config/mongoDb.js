const mongoose = require('mongoose');

const getDatabaseName = () => {
    const configuredName = process.env.MONGODB_DBNAME || process.env.MONGODB_DB_NAME || 'uomo_ecommerce';
    return String(configuredName).trim() || 'uomo_ecommerce';
};

const mongoDb = async () => {
    const dbName = getDatabaseName();

    await mongoose.connect(
        `mongodb+srv://${process.env.MONGODB_USERNAME}:${process.env.MONGODB_PASSWORD}@cluster0.nzekssh.mongodb.net/${dbName}?appName=Cluster0`,
        { dbName }
    );

    console.log(`Database Connected successfully: ${mongoose.connection.name}`);
};

module.exports = mongoDb;
