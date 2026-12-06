const rateLimit = require('express-rate-limit');
const { config } = require('../utils/config');

const authRateLimiter = rateLimit({
  windowMs: config.AUTH_RATE_LIMIT_WINDOW_MS,
  max: config.AUTH_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many authentication requests. Please try again later.'
    }
  }
});

module.exports = {
  authRateLimiter
};
