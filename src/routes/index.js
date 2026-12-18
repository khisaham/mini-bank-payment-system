const { Router } = require('express');
const validate = require('../middleware/validate');
const { registerAccountSchema, billPaymentSchema, accountParamsSchema } = require('../validators/schemas');
const accountController = require('../controllers/accountController');
const paymentController = require('../controllers/paymentController');
const db = require('../db');

const router = Router();

// Express 5 forwards rejected promises from async handlers to the error middleware.

router.get('/health', async (_req, res) => {
  await db.query('SELECT 1');
  res.json({ status: 'UP', database: 'UP', timestamp: new Date().toISOString() });
});

// (a) Account registration
router.post('/accounts', validate(registerAccountSchema), accountController.register);

// (b) Bill payment
router.post('/payments/bills', validate(billPaymentSchema), paymentController.payBill);

// (c) Mini-statement
router.get(
  '/accounts/:accountNumber/mini-statement',
  validate(accountParamsSchema, 'params'),
  accountController.miniStatement
);

module.exports = router;
