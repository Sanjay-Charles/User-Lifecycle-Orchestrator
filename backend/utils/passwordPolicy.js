const { config } = require('./config');

/**
 * Validates a plaintext password against the configured complexity policy.
 * Returns { valid: boolean, errors: string[] }.
 */
function validatePasswordPolicy(password, minLength = config.PASSWORD_MIN_LENGTH) {
  const errors = [];
  if (typeof password !== 'string' || password.length < minLength) {
    errors.push(`Password must be at least ${minLength} characters long`);
  }
  if (typeof password === 'string') {
    if (!/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }
    if (!/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }
    if (!/[0-9]/.test(password)) {
      errors.push('Password must contain at least one digit');
    }
    if (!/[^A-Za-z0-9]/.test(password)) {
      errors.push('Password must contain at least one special character');
    }
  }
  return {
    valid: errors.length === 0,
    errors
  };
}

module.exports = {
  validatePasswordPolicy
};
