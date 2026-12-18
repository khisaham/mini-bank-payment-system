const db = require('../db');
const config = require('../config');
const logger = require('../utils/logger');
const accountRepository = require('../repositories/accountRepository');
const transactionRepository = require('../repositories/transactionRepository');
const { ConflictError } = require('../utils/errors');
const { toMinor } = require('../utils/money');
const { generateReference } = require('../utils/reference');

const PG_UNIQUE_VIOLATION = '23505';

const accountService = {
  /**
   * Registers a CUSTOMER or MERCHANT account. A non-zero opening balance is
   * also written to the ledger so statements always reconcile to the balance.
   */
  async register({ accountNumber, name, accountType, openingBalance }) {
    const balance = toMinor(openingBalance);

    try {
      const account = await db.withTransaction(async (client) => {
        const created = await accountRepository.create(
          { accountNumber, name, accountType, balance, currency: config.currency },
          client
        );
        if (balance > 0) {
          await transactionRepository.record(
            {
              reference: generateReference('OB'),
              accountNumber,
              entryType: 'CREDIT',
              category: 'OPENING_BALANCE',
              amount: balance,
              balanceAfter: balance,
              description: 'Opening balance',
            },
            client
          );
        }
        return created;
      });

      logger.info({ accountNumber, accountType }, 'Account registered');
      return account;
    } catch (err) {
      // Let the UNIQUE constraint be the source of truth (safe under concurrent requests)
      if (err.code === PG_UNIQUE_VIOLATION) {
        throw new ConflictError(`Account ${accountNumber} already exists`, 'ACCOUNT_EXISTS');
      }
     logger.info({ code: err.code}, 'Transaction failed');
    }
  },
};

module.exports = accountService;
