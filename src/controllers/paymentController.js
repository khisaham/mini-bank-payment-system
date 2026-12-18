const paymentService = require("../services/paymentService");
const { present } = require("../utils/money");
const { ok } = require("../utils/response");
const { idempotencyKeySchema } = require("../validators/schemas");
const { ValidationError } = require("../utils/errors");

const toReceipt = (p) => ({
  reference: p.reference,
  status: p.status,
  customerAccountNumber: p.customer_account,
  merchantAccountNumber: p.merchant_account,
  billReference: p.bill_reference,
  narration: p.narration,
  billAmount: present(p.bill_amount),
  transactionCharge: present(p.charge),
  totalDebited: present(p.total_debit),
  paidAt: p.created_at,
});

const paymentController = {
  async payBill(req, res) {
    const keyCheck = idempotencyKeySchema.safeParse(req.get("Idempotency-Key"));
    if (!keyCheck.success) {
      throw new ValidationError(
        keyCheck.error.issues.map((i) => ({
          field: "Idempotency-Key",
          message: i.message,
        })),
      );
    }

    const { payment, replayed, merchant, customerBalance } =
      await paymentService.payBill(req.validated.body, {
        idempotencyKey: keyCheck.data,
      });

    if (replayed) {
      return ok(
        res,
        200,
        "Duplicate request - returning the original payment",
        toReceipt(payment),
      );
    }

    return ok(
      res,
      201,
      `Payment of ${present(payment.bill_amount).formatted} to ${merchant.name} was successful`,
      {
        ...toReceipt(payment),
        merchantName: merchant.name,
        customerAvailableBalance: present(customerBalance),
      },
    );
  },
};

module.exports = paymentController;
