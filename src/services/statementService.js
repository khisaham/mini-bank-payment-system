const config = require('../config');
const accountRepository = require('../repositories/accountRepository');
const transactionRepository = require('../repositories/transactionRepository');
const { NotFoundError } = require('../utils/errors');
const { present } = require('../utils/money');

const maskAccount = (n) => `${'*'.repeat(Math.max(n.length - 4, 0))}${n.slice(-4)}`;

const statementService = {
  /** Last N ledger entries (newest first) plus the current available balance. */
  async getMiniStatement(accountNumber) {
    const account = await accountRepository.findByNumber(accountNumber);
    if (!account) throw new NotFoundError(`Account ${accountNumber} was not found`, 'ACCOUNT_NOT_FOUND');

    const entries = await transactionRepository.findRecentByAccount(accountNumber, config.statementSize);

    return {
      account: {
        accountNumber: maskAccount(account.account_number),
        accountName: account.name,
        accountType: account.account_type,
        currency: account.currency,
      },
      availableBalance: present(account.balance),
      transactions: entries.map((t) => ({
        date: t.created_at,
        reference: t.reference,
        type: t.entry_type,
        category: t.category,
        description: t.description,
        amount: present(t.entry_type === 'DEBIT' ? -t.amount : t.amount),
        balanceAfter: present(t.balance_after),
      })),
      summary: {
        count: entries.length,
        message:
          entries.length === 0
            ? 'No transactions yet on this account.'
            : `Showing your last ${entries.length} transaction${entries.length > 1 ? 's' : ''}.`,
      },
      generatedAt: new Date().toISOString(),
    };
  },
};

module.exports = statementService;
