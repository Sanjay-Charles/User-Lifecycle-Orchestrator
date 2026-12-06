const AppError = require('../utils/AppError');

/**
 * Validates req.body, req.query, and req.params against provided Zod schemas.
 */
function validate(schemas = {}) {
  return (req, _res, next) => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      return next();
    } catch (err) {
      if (err && err.issues) {
        return next(err);
      }
      return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid request payload'));
    }
  };
}

module.exports = validate;
