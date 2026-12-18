const db = require('../db');

const paymentRepository = {
  async create(p, client = db) {
    const { rows } = await client.query(
      `INSERT INTO payments
         (reference, idempotency_key, customer_account, merchant_account, fee_account,
          bill_reference, narration, bill_amount, charge, total_debit, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'COMPLETED')
       RETURNING *`,
      [
        p.reference,
        p.idempotencyKey,
        p.customerAccount,
        p.merchantAccount,
        p.feeAccount,
        p.billReference,
        p.narration,
        p.billAmount,
        p.charge,
        p.totalDebit,
      ]
    );
    return rows[0];
  },

  async findByIdempotencyKey(key, client = db) {
    const { rows } = await client.query('SELECT * FROM payments WHERE idempotency_key = $1', [key]);
    return rows[0];
  },
};

module.exports = paymentRepository;
