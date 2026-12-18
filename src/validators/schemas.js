const { z } = require('zod');

const required = (label, type) => ({
  error: (iss) => (iss.input === undefined ? `${label} is required` : `${label} must be a ${type}`),
});

const accountNumber = (label = 'accountNumber') =>
  z
    .string(required(label, 'string'))
    .trim()
    .regex(/^\d{10,16}$/, `${label} must be 10-16 digits`);

/** A finite number with at most 2 decimal places. */
const money = (label) =>
  z
    .number(required(label, 'number'))
    .refine((v) => Number.isFinite(v), `${label} must be a valid number`)
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, `${label} can have at most 2 decimal places`);

const registerAccountSchema = z.strictObject({
  accountNumber: accountNumber(),
  name: z.string(required('name', 'string')).trim().min(2, 'name must be at least 2 characters').max(100),
  accountType: z.enum(['CUSTOMER', 'MERCHANT'], {
    error: "accountType must be either 'CUSTOMER' or 'MERCHANT'",
  }),
  openingBalance: money('openingBalance')
    .refine((v) => v >= 0, 'openingBalance cannot be negative')
    .refine((v) => v <= 100_000_000, 'openingBalance exceeds the maximum allowed'),
});

const billPaymentSchema = z
  .strictObject({
    customerAccountNumber: accountNumber('customerAccountNumber'),
    merchantAccountNumber: accountNumber('merchantAccountNumber'),
    amount: money('amount')
      .refine((v) => v >= 1, 'amount must be at least 1.00')
      .refine((v) => v <= 1_000_000, 'amount exceeds the single-payment limit of 1,000,000'),
    billReference: z.string().trim().min(1).max(50).optional(), // e.g. meter no., admission no., invoice no.
    narration: z.string().trim().min(1).max(140).optional(),
  })
  .refine((b) => b.customerAccountNumber !== b.merchantAccountNumber, {
    message: 'customer and merchant accounts must be different',
    path: ['merchantAccountNumber'],
  });

const accountParamsSchema = z.object({ accountNumber: accountNumber() });

const idempotencyKeySchema = z
  .string()
  .trim()
  .min(8, 'Idempotency-Key must be 8-64 characters')
  .max(64, 'Idempotency-Key must be 8-64 characters')
  .optional();

module.exports = { registerAccountSchema, billPaymentSchema, accountParamsSchema, idempotencyKeySchema };
