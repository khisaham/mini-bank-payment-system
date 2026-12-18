const db = require('../db');
const config = require('../config');
const logger = require('../utils/logger');
const accountRepository = require('../repositories/accountRepository');
const transactionRepository = require('../repositories/transactionRepository');
const paymentRepository = require('../repositories/paymentRepository');
const { NotFoundError, BusinessRuleError, AppError } = require('../utils/errors');
const { toMinor, present } = require('../utils/money');
const { generateReference } = require('../utils/reference');
const { calculateCharge } = require('../utils/charge');

const PG_UNIQUE_VIOLATION = '23505';

const assertAccount = (account, accountNumber, expectedType, role) => {
  if (!account) {
    throw new NotFoundError(`${role} account ${accountNumber} was not found`, `${role.toUpperCase()}_NOT_FOUND`);
  }
  if (account.account_type !== expectedType) {
    throw new BusinessRuleError(
      `Account ${accountNumber} is a ${account.account_type} account, expected ${expectedType}`,
      'INVALID_ACCOUNT_TYPE'
    );
  }
};

const paymentService = {
  /**
   * Bill payment — all balance updates run in ONE PostgreSQL transaction:
   *   0. Lock customer, merchant and fee accounts (SELECT ... FOR UPDATE)
   *   1. Debit customer  (bill amount + flat charge)
   *   2. Credit merchant (bill amount)
   *   3. Credit bank fee account (charge)
   *   4. Record the payment + ledger entries under a unique reference
   * Any failure triggers ROLLBACK, so nothing is partially applied.
   */
  async payBill({ customerAccountNumber, merchantAccountNumber, amount, billReference, narration }, 
    { idempotencyKey } = {}) {
    // Idempotency: a retried request (e.g. after a network timeout) must not charge twice.
    if (idempotencyKey) {
      const existing = await paymentRepository.findByIdempotencyKey(idempotencyKey);
      if (existing) {
        logger.info({ idempotencyKey, reference: existing.reference }, 'Idempotent replay of bill payment');
        return { payment: existing, replayed: true };
      }
    }

    const feeAccountNumber = config.bankFeeAccount.accountNumber;
    const billAmount = toMinor(amount);
    const charge = calculateCharge(billAmount);
    const totalDebit = billAmount + charge;
    const reference = generateReference('BP');

    try {
      const result = await db.withTransaction(async (client) => {
        // 0. Lock all three rows so concurrent payments can't read stale balances
        const locked = await accountRepository.lockMany(
          [customerAccountNumber, merchantAccountNumber, feeAccountNumber],
          client
        );
        const customer = locked[customerAccountNumber];
        const merchant = locked[merchantAccountNumber];
        assertAccount(customer, customerAccountNumber, 'CUSTOMER', 'Customer');
        assertAccount(merchant, merchantAccountNumber, 'MERCHANT', 'Merchant');
        if (!locked[feeAccountNumber]) {
          throw new AppError('Bank fee account is not configured', { status: 500, code: 'FEE_ACCOUNT_MISSING' });
        }

        if (customer.balance < totalDebit) {
          throw new BusinessRuleError('Insufficient funds to complete this payment', 'INSUFFICIENT_FUNDS', {
            billAmount: present(billAmount).formatted,
            charge: present(charge).formatted,
            required: present(totalDebit).formatted,
            available: present(customer.balance).formatted,
          });
        }

        const label = billReference ? ` (${billReference})` : '';
        const description = narration || `Bill payment to ${merchant.name}${label}`;

        // 1. Debit customer
        const customerBalance = await accountRepository.adjustBalance(customerAccountNumber, -totalDebit, client);
        await transactionRepository.record(
          {
            reference,
            accountNumber: customerAccountNumber,
            entryType: 'DEBIT',
            category: 'BILL_PAYMENT',
            amount: totalDebit,
            balanceAfter: customerBalance,
            description: `${description} - incl. ${present(charge).formatted} charge`,
          },
          client
        );

        // 2. Credit merchant
        const merchantBalance = await accountRepository.adjustBalance(merchantAccountNumber, billAmount, client);
        await transactionRepository.record(
          {
            reference,
            accountNumber: merchantAccountNumber,
            entryType: 'CREDIT',
            category: 'BILL_COLLECTION',
            amount: billAmount,
            balanceAfter: merchantBalance,
            description: `Bill payment from ${customer.name}${label}`,
          },
          client
        );

        // 3. Credit bank fee account
        const feeBalance = await accountRepository.adjustBalance(feeAccountNumber, charge, client);
        await transactionRepository.record(
          {
            reference,
            accountNumber: feeAccountNumber,
            entryType: 'CREDIT',
            category: 'TRANSACTION_CHARGE',
            amount: charge,
            balanceAfter: feeBalance,
            description: `Bill payment charge - ${reference}`,
          },
          client
        );

        // 4. Persist the payment record
        const payment = await paymentRepository.create(
          {
            reference,
            idempotencyKey: idempotencyKey || null,
            customerAccount: customerAccountNumber,
            merchantAccount: merchantAccountNumber,
            feeAccount: feeAccountNumber,
            billReference: billReference || null,
            narration: narration || null,
            billAmount,
            charge,
            totalDebit,
          },
          client
        );

        return { payment, customer, merchant, customerBalance };
      });

      logger.info(
        { reference, customer: customerAccountNumber, merchant: merchantAccountNumber, billAmount, charge },
        'Bill payment completed'
      );
      return { ...result, replayed: false };
    } catch (err) {
      // Two concurrent requests with the same Idempotency-Key: the loser returns the winner's payment.
      if (err.code === PG_UNIQUE_VIOLATION && idempotencyKey && err.constraint?.includes('idempotency')) {
        const existing = await paymentRepository.findByIdempotencyKey(idempotencyKey);
        if (existing) return { payment: existing, replayed: true };
      }
      if (!(err instanceof AppError)) {
        logger.error({ err, reference }, 'Bill payment failed and was rolled back');
      }
      throw err;
    }
  },
};

module.exports = paymentService;
