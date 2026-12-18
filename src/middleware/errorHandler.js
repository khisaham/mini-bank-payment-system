const { AppError } = require('../utils/errors');
const logger = require('../utils/logger');

const notFound = (req, _res, next) =>
  next(new AppError(`Route ${req.method} ${req.originalUrl} not found`, { status: 404, code: 'ROUTE_NOT_FOUND' }));

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, _next) => {
  // Malformed JSON body from express.json()
  if (err.type === 'entity.parse.failed') {
    err = new AppError('Request body must be valid JSON', { status: 400, code: 'INVALID_JSON' });
  }

  const isOperational = err instanceof AppError;
  const status = isOperational ? err.status : 500;
  const log = req.log || logger;

  if (status >= 500) log.error({ err }, 'Unhandled error');
  else log.warn({ code: err.code, details: err.details }, err.message);

  res.status(status).json({
    success: false,
    error: {
      code: isOperational ? err.code : 'INTERNAL_ERROR',
      message: isOperational ? err.message : 'Something went wrong. Please try again later.',
      ...(err.details && { details: err.details }),
    },
    requestId: req.id,
    timestamp: new Date().toISOString(),
  });
};

module.exports = { notFound, errorHandler };
