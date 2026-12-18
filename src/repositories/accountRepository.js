const db = require('../db');

/**
 * Every method takes an optional `client` so it can participate in a
 * transaction; without one it runs on the shared pool.
 */
const accountRepository = {
  async findByNumber(accountNumber, client = db) {
    const { rows } = await client.query('SELECT * FROM accounts WHERE account_number = $1', [accountNumber]);
    return rows[0];
  },

  /**
   * Locks the given accounts (SELECT ... FOR UPDATE) for the rest of the transaction.
   * Locking in a consistent (sorted) order prevents deadlocks between concurrent payments.
   */
  async lockMany(accountNumbers, client) {
    const sorted = [...new Set(accountNumbers)].sort();
    const { rows } = await client.query(
      `SELECT * FROM accounts WHERE account_number = ANY($1) ORDER BY account_number FOR UPDATE`,
      [sorted]
    );
    return Object.fromEntries(rows.map((r) => [r.account_number, r]));
  },

  async create({ accountNumber, name, accountType, balance, currency }, client = db) {
    const { rows } = await client.query(
      `INSERT INTO accounts (account_number, name, account_type, balance, currency)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [accountNumber, name, accountType, balance, currency]
    );
    return rows[0];
  },

  /** Adjusts a balance by a signed delta and returns the new balance. */
  async adjustBalance(accountNumber, delta, client) {
    const { rows } = await client.query(
      `UPDATE accounts
          SET balance = balance + $2, updated_at = NOW()
        WHERE account_number = $1
        RETURNING balance`,
      [accountNumber, delta]
    );
    return rows[0]?.balance;
  },
};

module.exports = accountRepository;
