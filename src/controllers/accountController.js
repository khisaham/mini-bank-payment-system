const accountService = require("../services/accountService");
const statementService = require("../services/statementService");
const { present } = require("../utils/money");
const { ok } = require("../utils/response");

const accountController = {
  async register(req, res) {
    const account = await accountService.register(req.validated.body);
    ok(
      res,
      201,
      `${account.account_type === "CUSTOMER" ? "Customer" : "Merchant"} account created successfully`,
      {
        accountNumber: account.account_number,
        accountName: account.name,
        accountType: account.account_type,
        currency: account.currency,
        balance: present(account.balance),
        createdAt: account.created_at,
      },
    );
  },

  async miniStatement(req, res) {
    const statement = await statementService.getMiniStatement(
      req.validated.params.accountNumber,
    );
    ok(res, 200, "Mini-statement retrieved successfully", statement);
  },
};

module.exports = accountController;
