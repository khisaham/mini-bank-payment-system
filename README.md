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

## Future improvements

### Payments and money
- **Multi-currency and conversion.** Let accounts hold different currencies (KES, UGX, TZS, USD) and convert using rates from a provider such as the Central Bank of Kenya or an FX API. Save the rate used and the rate's timestamp on every payment so it can be audited later, and apply an FX margin as a separate fee entry.
- **Tiered and per-merchant pricing.** Add a `TIERED` billing strategy (for example 0–1,000 → KES 15, 1,001–10,000 → KES 30) and let individual merchants (schools, hospitals) have negotiated or zero charges.
- **Excise duty and VAT on fees.** Post taxes on transaction charges to a separate tax account, as Kenyan regulations require.
- **Reversals and refunds.** Add a `POST /payments/:reference/reverse` endpoint that writes opposite ledger entries rather than editing or deleting the history.
- **Scheduled and recurring bills.** Let customers set up standing orders for rent, school fees or utilities.
- **Bill validation with the merchant.** Before charging, check the bill reference (meter number, admission number) against the merchant's system and show the customer the amount due.

### Compliance and risk
- **Country and jurisdiction checks.** Store a country on each account, and block or flag cross-border payments, sanctioned countries, or merchants that aren't licensed in the customer's country.
- **Transaction limits.** Add per-transaction, daily and monthly limits that depend on the customer's KYC tier, in line with CBK guidelines.
- **KYC and account status.** Block payments from accounts that are unverified, dormant, frozen or closed.
- **Fraud and AML monitoring.** Flag velocity spikes, unusually large amounts and new-merchant patterns, and produce reports for suspicious transactions.
- **Merchant onboarding.** Require KRA PIN, business registration and settlement-account checks before a merchant can receive payments.

### Security
- **Authentication and authorisation.** Add JWT or OAuth2. A customer should only be able to pay from, and see the statement of, their own account.
- **Rate limiting and request signing.** Add HMAC signatures for partner or merchant integrations.
- **Data protection.** Hide sensitive fields in logs and encrypt them at rest, in line with the Kenya Data Protection Act.
- **Full audit trail.** Record who did what, when and from where.

### Notifications and customer experience
- SMS or email receipts (for example via Africa's Talking).
- Merchant webhooks when a payment is received.
- A full statement with date filters and pagination, plus PDF or CSV export.
- Customer-friendly error messages in English and Swahili.

### Engineering
- **Database migrations.** Use a migration tool such as `node-pg-migrate` or Knex instead of running `schema.sql` on startup.
- **API documentation.** Serve OpenAPI/Swagger docs at `/api/docs`.
- **CI/CD.** Add a Docker image and a pipeline that runs lint, tests and a build on every push.
- **Observability.** Add metrics and tracing (Prometheus, OpenTelemetry) and a readiness probe for Kubernetes.
- **Daily reconciliation job.** Check that the ledger totals match the account balances and that total debits equal total credits.
- **Outbox pattern** for publishing payment events to Kafka or RabbitMQ reliably.
- **Load testing** with k6 to check how the row locking behaves under heavy concurrency.
