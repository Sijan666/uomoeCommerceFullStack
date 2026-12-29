const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { getUploadDir } = require('../config/uploadPath');

const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024;

const IMAGE_MIME_BY_EXT = {
    '.jpg': ['image/jpeg'],
    '.jpeg': ['image/jpeg'],
    '.png': ['image/png'],
    '.webp': ['image/webp'],
};

const SPREADSHEET_MIME_BY_EXT = {
    '.xlsx': [
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/octet-stream',
    ],
};

const getSafeExtension = (originalName) => path.extname(String(originalName || '')).toLowerCase();

const createFileFilter = (allowedMimeByExt) => (req, file, cb) => {
    const ext = getSafeExtension(file.originalname);
    const allowedMimes = allowedMimeByExt[ext];
    const mime = String(file.mimetype || '').toLowerCase();

    if (!allowedMimes || !allowedMimes.includes(mime)) {
        return cb(new Error('Invalid file type. Only allowed file types may be uploaded.'));
    }

    return cb(null, true);
};

const createFilename = (allowedMimeByExt) => (req, file, cb) => {
    const ext = getSafeExtension(file.originalname);
    if (!allowedMimeByExt[ext]) {
        return cb(new Error('Invalid file extension.'));
    }
    return cb(null, `${crypto.randomUUID()}${ext}`);
};

const createStorage = (allowedMimeByExt) =>
    multer.diskStorage({
        destination: function (req, file, cb) {
            try {
                const uploadDir = getUploadDir();
                fs.mkdirSync(uploadDir, { recursive: true });
                cb(null, uploadDir);
            } catch (error) {
                cb(error);
            }
        },
        filename: createFilename(allowedMimeByExt),
    });

const imageUpload = multer({
    storage: createStorage(IMAGE_MIME_BY_EXT),
    limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
    fileFilter: createFileFilter(IMAGE_MIME_BY_EXT),
});

const spreadsheetUpload = multer({
    storage: createStorage(SPREADSHEET_MIME_BY_EXT),
    limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
    fileFilter: createFileFilter(SPREADSHEET_MIME_BY_EXT),
});

module.exports = imageUpload;
module.exports.spreadsheetUpload = spreadsheetUpload;
module.exports.MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_BYTES;
