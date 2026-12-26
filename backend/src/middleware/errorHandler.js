const { sendError } = require('../utils/apiResponse');

class AppError extends Error {
  constructor(message, statusCode = 500, errors = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function notFoundHandler(req, res) {
  return sendError(res, `Route not found: ${req.method} ${req.originalUrl}`, 404);
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return sendError(res, `A record with this ${field} already exists.`, 409);
  }
  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e) => ({ field: e.path, message: e.message }));
    return sendError(res, 'Validation failed.', 400, details);
  }
  if (err.name === 'CastError') {
    return sendError(res, `Invalid identifier format for ${err.path}.`, 400);
  }
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return sendError(res, 'Session expired or invalid token. Please log in again.', 401);
  }
  if (err.code === 'LIMIT_FILE_SIZE') {
    return sendError(res, 'File exceeds maximum allowed size (15 MB).', 400);
  }

  const statusCode = err.statusCode || 500;
  const message = err.isOperational ? err.message : process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message || 'Internal server error';
  if (statusCode >= 500 && process.env.NODE_ENV !== 'test') {
    console.error('[API Error]', err);
  }
  return sendError(res, message, statusCode, err.errors);
}

module.exports = { AppError, asyncHandler, notFoundHandler, errorHandler };

