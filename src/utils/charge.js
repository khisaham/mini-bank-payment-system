const config = require('../config');
const { toMinor } = require('./money');

const STRATEGIES = ['FLAT', 'PERCENTAGE'];

/** Fails fast on startup instead of charging customers the wrong amount at runtime. */
const assertBillingConfig = (billing = config.billing) => {
  const { strategy, value, minCharge, maxCharge } = billing;
  if (!STRATEGIES.includes(strategy)) {
    throw new Error(`BILLING_STRATEGY must be one of ${STRATEGIES.join(', ')} (got "${strategy}")`);
  }
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`BILL_PAYMENT_CHARGE must be a non-negative number (got "${value}")`);
  }
  if (strategy === 'PERCENTAGE' && value > 100) {
    throw new Error(`BILL_PAYMENT_CHARGE cannot exceed 100 for PERCENTAGE (got ${value})`);
  }
  if (minCharge !== undefined && maxCharge !== undefined && minCharge > maxCharge) {
    throw new Error('BILL_PAYMENT_MIN_CHARGE cannot be greater than BILL_PAYMENT_MAX_CHARGE');
  }
};

/**
 * Returns the transaction charge in minor units (cents) for a bill amount in minor units.
 *   FLAT:       charge = value                        e.g. 30   -> KES 30.00
 *   PERCENTAGE: charge = billAmount * value / 100     e.g. 1.5% of KES 2,000 -> KES 30.00
 */
const calculateCharge = (billAmountMinor, billing = config.billing) => {
  const { strategy, value, minCharge, maxCharge } = billing;

  let charge = strategy === 'PERCENTAGE' ? Math.round((billAmountMinor * value) / 100) : toMinor(value);

  if (minCharge !== undefined) charge = Math.max(charge, toMinor(minCharge));
  if (maxCharge !== undefined) charge = Math.min(charge, toMinor(maxCharge));

  return charge;
};

module.exports = { calculateCharge, assertBillingConfig, STRATEGIES };