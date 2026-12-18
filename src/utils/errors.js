/**
 * Operational errors carry an HTTP status and a stable, machine-readable code
 * so API consumers can react without parsing messages.
 */
class AppError extends Error {
  constructor(message, { status = 500, code = 'INTERNAL_ERROR', details } = {}) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

class ValidationError extends AppError {
  constructor(details) {
    super('Request validation failed', { status: 400, code: 'VALIDATION_ERROR', details });
  }
}

class NotFoundError extends AppError {
  constructor(message, code = 'NOT_FOUND') {
    super(message, { status: 404, code });
  }
}

class ConflictError extends AppError {
  constructor(message, code = 'CONFLICT') {
    super(message, { status: 409, code });
  }
}

class BusinessRuleError extends AppError {
  constructor(message, code, details) {
    super(message, { status: 422, code, details });
  }
}

module.exports = { AppError, ValidationError, NotFoundError, ConflictError, BusinessRuleError };
