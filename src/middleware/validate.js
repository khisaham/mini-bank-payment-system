const { ValidationError } = require('../utils/errors');

/**
 * Validates req[source] against a zod schema and replaces it with the parsed
 * (trimmed / coerced) value so downstream code only sees clean data.
 */
const validate =
  (schema, source = 'body') =>
  (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        field: i.path.join('.') || source,
        message: i.message,
      }));
      return next(new ValidationError(details));
    }
    req.validated = { ...(req.validated || {}), [source]: result.data };
    return next();
  };

module.exports = validate;
