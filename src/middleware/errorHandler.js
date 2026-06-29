const { sendError } = require('../utils/apiResponse');
const { captureException } = require('../utils/sentry');

const errorHandler = (err, req, res, next) => {
  console.error(err.stack);

  if (!err.isOperational && (err.statusCode || 500) >= 500) {
    captureException(err, {
      path: req.originalUrl,
      method: req.method,
      userId: req.user?._id?.toString(),
    });
  }

  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map((e) => e.message);
    return sendError(res, 400, 'Validation Error', errors);
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return sendError(res, 400, `${field} already exists`);
  }

  if (err.name === 'CastError') {
    return sendError(res, 400, 'Invalid ID format');
  }

  if (err.name === 'JsonWebTokenError') {
    return sendError(res, 401, 'Invalid token');
  }

  if (err.name === 'GeminiQuotaError' || err.isQuotaError) {
    return sendError(res, 429, err.message || 'AI service quota exceeded. Please wait and try again.');
  }

  if (err.name === 'GeminiBusyError' || err.isBusyError) {
    return sendError(res, 503, err.message || 'AI service is busy. Please try again shortly.');
  }

  if (err.name === 'MulterError') {
    return sendError(res, 400, err.code === 'LIMIT_FILE_SIZE' ? 'File too large (max 50MB)' : err.message);
  }

  if (err.message?.includes('not allowed') || err.message?.includes('Unsupported file type') || err.message?.includes('extract enough text')) {
    return sendError(res, 400, err.message);
  }

  return sendError(res, err.statusCode || 500, err.message || 'Internal Server Error');
};

module.exports = errorHandler;
