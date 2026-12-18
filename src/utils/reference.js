const crypto = require('crypto');

/**
 * Generates a unique, human-friendly payment reference.
 * Format: BP-YYYYMMDD-XXXXXXXX  (e.g. BP-20261218-7F3A9C1D)
 * Uniqueness is additionally guaranteed by a UNIQUE constraint in the database.
 */
const generateReference = (prefix = 'BP') => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const random = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${date}-${random}`;
};

module.exports = { generateReference };
