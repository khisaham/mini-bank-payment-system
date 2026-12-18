const pino = require('pino');
const config = require('../config');

const logger = pino({
  level: config.logLevel,
  base: { service: 'merchant-bill-payments' },
  timestamp: pino.stdTimeFunctions.isoTime,
  // Never leak sensitive data into logs
  redact: ['req.headers.authorization', 'req.headers.cookie'],
});

module.exports = logger;
