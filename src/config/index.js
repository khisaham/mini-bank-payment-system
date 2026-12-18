require('dotenv').config();

const isTest = process.env.NODE_ENV === 'test';

const config = Object.freeze({
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  logLevel: process.env.LOG_LEVEL || (isTest ? 'silent' : 'info'),

  db: {
    connectionString: isTest
      ? process.env.TEST_DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/bill_payments_test'
      : process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/bill_payments',
    max: Number(process.env.DB_POOL_MAX) || 10,
  },

  // Business rules
  currency: process.env.CURRENCY || 'KES',
  billCharge: Number(process.env.BILL_PAYMENT_CHARGE) || 30,
  bankFeeAccount: {
    accountNumber: process.env.BANK_FEE_ACCOUNT_NUMBER || '9000000001',
    name: 'Bank Fee Income Account',
  },
  statementSize: 5,
});

module.exports = config;
