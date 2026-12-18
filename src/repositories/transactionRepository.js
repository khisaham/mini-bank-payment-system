const db = require('../db');

const transactionRepository = {
  async record({ reference, accountNumber, entryType, category, amount, balanceAfter, description }, client = db) {
    await client.query(
      `INSERT INTO transactions
         (reference, account_number, entry_type, category, amount, balance_after, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [reference, accountNumber, entryType, category, amount, balanceAfter, description]
    );
  },

  async findRecentByAccount(accountNumber, limit, client = db) {
    const { rows } = await client.query(
      `SELECT * FROM transactions
        WHERE account_number = $1
        ORDER BY id DESC
        LIMIT $2`,
      [accountNumber, limit]
    );
    return rows;
  },
};

module.exports = transactionRepository;
