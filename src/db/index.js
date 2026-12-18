const fs = require('fs');
const path = require('path');
const { Pool, types } = require('pg');
const config = require('../config');
const logger = require('../utils/logger');

// BIGINT (int8) comes back as a string by default; our values are cents and fit safely in a JS number.
types.setTypeParser(20, (v) => Number(v));

const pool = new Pool({ connectionString: config.db.connectionString, max: config.db.max });

pool.on('error', (err) => logger.error({ err }, 'Unexpected PostgreSQL pool error'));

const query = (text, params) => pool.query(text, params);

/**
 * Runs `work(client)` inside BEGIN/COMMIT on a single connection.
 * Any thrown error triggers ROLLBACK, so all writes succeed or fail together.
 */
const withTransaction = async (work) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch((rbErr) => logger.error({ err: rbErr }, 'Rollback failed'));
    throw err;
  } finally {
    client.release();
  }
};

/** Creates tables (idempotent) and seeds the bank fee account. */
const migrate = async () => {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);

  const { accountNumber, name } = config.bankFeeAccount;
  const { rowCount } = await pool.query(
    `INSERT INTO accounts (account_number, name, account_type, balance, currency)
     VALUES ($1, $2, 'BANK_FEE', 0, $3)
     ON CONFLICT (account_number) DO NOTHING`,
    [accountNumber, name, config.currency]
  );
  if (rowCount) logger.info({ accountNumber }, 'Seeded bank fee account');
  logger.info('Database migrated');
};

const close = () => pool.end();

module.exports = { pool, query, withTransaction, migrate, close };
