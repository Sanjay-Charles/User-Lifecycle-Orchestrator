const SENSITIVE_KEYS = new Set([
  'password',
  'currentpassword',
  'newpassword',
  'passwordhash',
  'password_hash',
  'token',
  'jwt',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'refresh_token',
  'sessiontoken',
  'session_token',
  'tokenidentifier',
  'token_identifier',
  'authorization',
  'secret'
]);

/**
 * Normalizes client IP from Express request (honors trust proxy when enabled).
 */
function getClientIp(req) {
  const raw = req.ip || req.socket?.remoteAddress || '0.0.0.0';
  if (raw.startsWith('::ffff:')) {
    return raw.slice(7);
  }
  return raw;
}

/**
 * Strips control characters and angle brackets from plain text inputs to mitigate stored XSS.
 */
function sanitizeText(value) {
  if (typeof value !== 'string') return value;
  let cleaned = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if ((code >= 0 && code <= 31) || code === 127) {
      continue;
    }
    const ch = value[i];
    if (ch !== '<' && ch !== '>') {
      cleaned += ch;
    }
  }
  return cleaned.trim();
}

/**
 * Recursively strips sensitive credential/token keys from metadata before logging or responding.
 */
function sanitizeMetadata(input) {
  if (input === null || input === undefined) {
    return null;
  }
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeMetadata(item));
  }
  if (typeof input === 'object') {
    const output = {};
    for (const [key, val] of Object.entries(input)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        output[key] = '[REDACTED]';
      } else {
        output[key] = sanitizeMetadata(val);
      }
    }
    return output;
  }
  if (typeof input === 'string') {
    return sanitizeText(input);
  }
  return input;
}

module.exports = {
  getClientIp,
  sanitizeText,
  sanitizeMetadata
};
