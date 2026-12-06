const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { config } = require('../utils/config');

/**
 * Parses durations such as '1h', '15m', '7d', '30s' into milliseconds.
 */
function parseDurationMs(duration) {
  if (typeof duration === 'number' && Number.isFinite(duration)) {
    return duration * 1000;
  }
  const match = String(duration).trim().match(/^(\d+)([smhd])$/i);
  if (!match) {
    return 3600 * 1000;
  }
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 3600 * 1000,
    d: 86400 * 1000
  };
  return value * multipliers[unit];
}

function generateTokenIdentifier() {
  return crypto.randomUUID();
}

function signAccessToken({ userId, tokenIdentifier }) {
  return jwt.sign(
    {
      sub: String(userId),
      jti: tokenIdentifier
    },
    config.JWT_SECRET,
    {
      expiresIn: config.JWT_EXPIRES_IN,
      issuer: 'ulo-iam',
      audience: 'ulo-client'
    }
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, config.JWT_SECRET, {
    issuer: 'ulo-iam',
    audience: 'ulo-client'
  });
}

module.exports = {
  parseDurationMs,
  generateTokenIdentifier,
  signAccessToken,
  verifyAccessToken
};
