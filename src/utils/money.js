const config = require('../config');

/**
 * All money is stored as integer minor units (cents) to avoid floating-point
 * rounding errors, e.g. 0.1 + 0.2 !== 0.3.
 */
const toMinor = (amount) => Math.round(Number(amount) * 100);
const toMajor = (minor) => Number((minor / 100).toFixed(2));

const formatter = new Intl.NumberFormat('en-KE', {
  style: 'currency',
  currency: config.currency,
  minimumFractionDigits: 2,
});

/** Returns a value + human-readable string, e.g. { amount: 1530, formatted: "KES 1,530.00" } */
const present = (minor) => ({
  amount: toMajor(minor),
  formatted: formatter.format(toMajor(minor)).replace(/\u00a0/g, ' '),
});

module.exports = { toMinor, toMajor, present };
