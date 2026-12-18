const app = require('./app');
const config = require('./config');
const db = require('./db');
const logger = require('./utils/logger');

const start = async () => {
  try {
    await db.migrate();
  } catch (err) {
    logger.fatal({ err }, 'Could not connect to PostgreSQL - check DATABASE_URL');
    process.exit(1);
  }

  const server = app.listen(config.port, () =>
    logger.info(`Merchant Bill Payments API listening on ${config.port}`)
  );

  const shutdown = (signal) => {
    logger.info({ signal }, 'Shutting down gracefully');
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled promise rejection'));
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  process.exit(1);
});

start();
