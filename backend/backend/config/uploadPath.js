const path = require('path');

const getUploadDir = () => {
    const configuredDir = String(process.env.UPLOAD_DIR || '').trim();
    if (configuredDir) {
        return path.resolve(configuredDir);
    }
    return path.resolve(__dirname, '..', 'uploads');
};

module.exports = { getUploadDir };
