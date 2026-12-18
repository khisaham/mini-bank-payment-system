# Merchant Bill Payments API

A Node.js (Express 5) + PostgreSQL service that lets bank customers pay merchants (utilities, schools, retailers) from their accounts. Each payment attracts a flat **KES 30** charge credited to the bank's fee account.

## Quick setup

```bash
# 1. Start PostgreSQL (or use your own instance and edit .env)
docker compose up -d

# 2. Install and configure
npm install
cp .env.example .env

# 3. Run (tables + bank fee account are created automatically on startup)
npm start          # or: npm run dev  (pretty logs, auto-reload)

# 4. Test
npm test
```

## Endpoints

| # | Method | Path | Purpose |
|---|--------|------|---------|
| a | `POST` | `/api/v1/accounts` | Register a CUSTOMER or MERCHANT account |
| b | `POST` | `/api/v1/payments/bills` | Pay a bill (atomic) |
| c | `GET`  | `/api/v1/accounts/:accountNumber/mini-statement` | Last 5 transactions + available balance |
| – | `GET`  | `/api/v1/health` | Liveness + DB check |

### (a) Register account
```json
POST /api/v1/accounts
{ "accountNumber": "0110234567", "name": "Khisa Masinde", "accountType": "CUSTOMER", "openingBalance": 10000 }
```
`201 Created`. `409 ACCOUNT_EXISTS` if the number is taken.

### (b) Bill payment
```json
POST /api/v1/payments/bills
Idempotency-Key: 7b1d0f6c-pay-001        (optional)
{ "customerAccountNumber": "0110234567", "merchantAccountNumber": "5500112233",
  "amount": 2450.50, "billReference": "METER-778812", "narration": "December power bill" }
```
```json
{
  "success": true,
  "message": "Payment of Ksh 2,450.50 to Kenya Power was successful",
  "data": {
    "reference": "BP-20261218-A525C2A4",
    "status": "COMPLETED",
    "billAmount":        { "amount": 2450.5, "formatted": "Ksh 2,450.50" },
    "transactionCharge": { "amount": 30,     "formatted": "Ksh 30.00" },
    "totalDebited":      { "amount": 2480.5, "formatted": "Ksh 2,480.50" },
    "customerAvailableBalance": { "amount": 7519.5, "formatted": "Ksh 7,519.50" }
  }
}
```

### (c) Mini-statement
Returns the masked account, available balance, and the last 5 ledger entries (newest first), each with a signed amount and running balance.

## Design decisions

**Atomicity (all succeed or fail together).** A payment runs inside one PostgreSQL transaction (`BEGIN … COMMIT`, with `ROLLBACK` on any error):

1. Lock the customer, merchant and fee rows with `SELECT … FOR UPDATE`, **in sorted order** so concurrent payments can't deadlock.
2. Check the funds against the locked balance.
3. Debit the customer (amount + 30), credit the merchant (amount), credit the fee account (30).
4. Write three ledger entries and the payment record, all under one reference.

**Concurrency safety.** Because of the row locks, parallel payments can't both spend the same balance. A test fires 6 simultaneous payments at an account that can afford only 3, and exactly 3 succeed. `CHECK (balance >= 0)` in the database is a final safeguard.

**Idempotency.** An optional `Idempotency-Key` header means a retried request (for example after a mobile network timeout) returns the original payment instead of charging twice.

**Money handling.** Amounts are stored as `BIGINT` cents, so floating-point errors can't creep in. Inputs may have at most 2 decimal places. Responses give both a numeric and a formatted value.

**Ledger.** Every balance movement, including the opening balance, is an append-only row in `transactions` with `balance_after`. The mini-statement therefore always reconciles to the account balance.

**Validation.** Zod schemas cover:
- Account numbers must be 10–16 digits.
- The account type must be an allowed value.
- Amounts must be non-negative or positive (as relevant), with at most 2 decimals and within set limits.
- A customer can't pay itself, and unknown fields are rejected.

Business rules return `422` (insufficient funds, wrong account type). Missing accounts return `404`.

**Logging and errors.**
- Logs are structured JSON from Pino, with a request ID on every line (an incoming `X-Request-Id` is honoured).
- A central error handler returns a consistent envelope: `{ success, error: { code, message, details }, requestId, timestamp }`.
- 5xx errors are logged with stack traces, but clients only see a generic message.

## Structure
```
src/
  app.js, server.js        Express setup, graceful startup/shutdown
  config/                  env-driven settings (charge, fee account, currency)
  db/                      pg pool, withTransaction(), schema.sql, migrate()
  validators/              zod schemas
  middleware/              validate, error handler
  controllers/             HTTP layer -> shapes responses
  services/                business logic (account, payment, statement)
  repositories/            SQL only
  utils/                   logger, errors, money, reference, response
tests/api.test.js          integration tests (node:test + supertest)
```
