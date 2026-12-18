require("dotenv").config();

const isTest = process.env.NODE_ENV === "test";

const config = Object.freeze({
  env: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 3000,
  logLevel: process.env.LOG_LEVEL || (isTest ? "silent" : "info"),

  db: {
    connectionString: isTest
      ? process.env.TEST_DATABASE_URL ||
        "postgres://postgres:postgres@localhost:5432/bill_payments_test"
      : process.env.DATABASE_URL ||
        "postgres://postgres:postgres@localhost:5432/bill_payments",
    max: Number(process.env.DB_POOL_MAX) || 10,
  },

  // Business rules
  currency: process.env.CURRENCY || "KES",
  billCharge: Number(process.env.BILL_PAYMENT_CHARGE) || 30,
  bankFeeAccount: {
    accountNumber: process.env.BANK_FEE_ACCOUNT_NUMBER || "9000000001",
    name: "Bank Fee Income Account",
  },
  billing: {
    // FLAT       -> BILL_PAYMENT_CHARGE is a fixed amount, e.g. 30 = KES 30.00
    // PERCENTAGE -> BILL_PAYMENT_CHARGE is a rate, e.g. 1.5 = 1.5% of the bill amount
    strategy: (process.env.BILLING_STRATEGY || "FLAT").trim().toUpperCase(),
    value:
      process.env.BILL_PAYMENT_CHARGE === undefined
        ? 30
        : Number(process.env.BILL_PAYMENT_CHARGE),
    minCharge: process.env.BILL_PAYMENT_MIN_CHARGE
      ? Number(process.env.BILL_PAYMENT_MIN_CHARGE)
      : undefined,
    maxCharge: process.env.BILL_PAYMENT_MAX_CHARGE
      ? Number(process.env.BILL_PAYMENT_MAX_CHARGE)
      : undefined,
  },
  statementSize: 5,
});

module.exports = config;
