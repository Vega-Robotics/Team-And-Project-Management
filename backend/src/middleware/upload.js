const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { env } = require('../config/env');
const { ALLOWED_FILE_EXTENSIONS } = require('../constants/roles');
const { AppError } = require('./errorHandler');
const { generateRandomToken } = require('../utils/crypto');

if (!fs.existsSync(env.UPLOAD_DIR)) {
  fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const orgFolder = req.orgId ? String(req.orgId) : 'common';
    const targetDir = path.join(env.UPLOAD_DIR, orgFolder);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    cb(null, targetDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeName = `${Date.now()}-${generateRandomToken(8)}${ext}`;
    cb(null, safeName);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_FILE_EXTENSIONS.includes(ext)) {
    return cb(new AppError(`File type ${ext || 'unknown'} is not allowed.`, 400), false);
  }
  return cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB
});

module.exports = { upload };

