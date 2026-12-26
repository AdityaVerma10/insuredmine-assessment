const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const multer = require('multer');
const env = require('../config/env');
const AppError = require('../utils/AppError');

const ALLOWED_EXTENSIONS = ['.csv', '.xlsx'];

function getExtension(file) {
  return path.extname(file.originalname).toLowerCase();
}

const upload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (req, file, callback) => callback(null, `import-${randomUUID()}${getExtension(file)}`),
  }),
  limits: { fileSize: env.maxUploadSizeBytes, files: 1 },
  fileFilter: (req, file, callback) => {
    if (ALLOWED_EXTENSIONS.includes(getExtension(file))) return callback(null, true);
    return callback(new AppError(415, 'Only .csv and .xlsx files are supported'));
  },
});

module.exports = { uploadSingleFile: upload.single('file') };
