const { ZodError } = require('zod');
const AppError = require('../utils/AppError');

function notFoundHandler(_req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', 'The requested resource was not found'));
}

function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    const payload = {
      error: {
        code: err.code,
        message: err.message
      }
    };
    if (err.details) {
      payload.error.details = err.details;
    }
    return res.status(err.statusCode).json(payload);
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request input',
        details: err.issues.map((issue) => ({
          field: issue.path.join('.') || 'body',
          message: issue.message
        }))
      }
    });
  }

  if (err && (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError')) {
    return res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication token is invalid or expired'
      }
    });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body'
      }
    });
  }

  // Log operational/unexpected errors internally without leaking details or secrets to clients
  console.error('[ULO Error]', err && err.code ? `${err.code}: ${err.message}` : err?.message || 'Unknown error');

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred'
    }
  });
}

module.exports = {
  notFoundHandler,
  errorHandler
};
