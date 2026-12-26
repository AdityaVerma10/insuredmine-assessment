const multer = require('multer');
const AppError = require('../utils/AppError');
const { isDatabaseUnavailable } = require('../utils/databaseErrors');

function handleNotFound(req, res, next) {
  next(new AppError(404, `Route ${req.method} ${req.path} not found`));
}

function toAppError(error) {
  if (error instanceof AppError) return error;

  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') return new AppError(413, 'The uploaded file is too large');
    return new AppError(400, `Upload failed: ${error.message}. Send one file in the "file" field.`);
  }
  if (isDatabaseUnavailable(error)) {
    return new AppError(503, 'The database is not available');
  }
  // Errors raised by Express itself, such as malformed JSON.
  if (error.expose && error.statusCode < 500) return new AppError(error.statusCode, error.message);

  return null;
}

// Express recognises error handlers by their four parameters.
function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);

  const appError = toAppError(error);
  if (!appError) console.error(error);

  return res.status(appError?.statusCode ?? 500).json({
    success: false,
    error: {
      message: appError?.message ?? 'Something went wrong',
      details: appError?.details,
    },
  });
}

module.exports = { handleNotFound, handleError };
