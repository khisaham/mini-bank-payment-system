-- Money columns are BIGINT minor units (cents) to avoid floating-point errors.
-- CHECK (balance >= 0) is the last line of defence against overdrafts.

CREATE TABLE IF NOT EXISTS accounts (
  id              BIGSERIAL PRIMARY KEY,
  account_number  VARCHAR(16)  NOT NULL UNIQUE,
  name            VARCHAR(100) NOT NULL,
  account_type    VARCHAR(10)  NOT NULL CHECK (account_type IN ('CUSTOMER', 'MERCHANT', 'BANK_FEE')),
  balance         BIGINT       NOT NULL DEFAULT 0 CHECK (balance >= 0),
  currency        CHAR(3)      NOT NULL,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Business record of a bill payment, keyed by a unique reference.
CREATE TABLE IF NOT EXISTS payments (
  id                BIGSERIAL PRIMARY KEY,
  reference         VARCHAR(32)  NOT NULL UNIQUE,
  idempotency_key   VARCHAR(64)  UNIQUE,
  customer_account  VARCHAR(16)  NOT NULL REFERENCES accounts(account_number),
  merchant_account  VARCHAR(16)  NOT NULL REFERENCES accounts(account_number),
  fee_account       VARCHAR(16)  NOT NULL REFERENCES accounts(account_number),
  bill_reference    VARCHAR(50),
  narration         VARCHAR(140),
  bill_amount       BIGINT       NOT NULL CHECK (bill_amount > 0),
  charge            BIGINT       NOT NULL CHECK (charge >= 0),
  total_debit       BIGINT       NOT NULL,
  status            VARCHAR(12)  NOT NULL DEFAULT 'COMPLETED',
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Append-only ledger: one row per account movement with the running balance.
CREATE TABLE IF NOT EXISTS transactions (
  id              BIGSERIAL PRIMARY KEY,
  reference       VARCHAR(32)  NOT NULL,
  account_number  VARCHAR(16)  NOT NULL REFERENCES accounts(account_number),
  entry_type      VARCHAR(6)   NOT NULL CHECK (entry_type IN ('DEBIT', 'CREDIT')),
  category        VARCHAR(30)  NOT NULL,
  amount          BIGINT       NOT NULL CHECK (amount > 0),
  balance_after   BIGINT       NOT NULL,
  description     VARCHAR(255) NOT NULL,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_txn_account_recent ON transactions (account_number, id DESC);
