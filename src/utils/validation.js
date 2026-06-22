'use strict';

const ApiError = require('./ApiError');

/**
 * Minimal hand-rolled validation helpers. Kept dependency-free; for a larger
 * project we'd reach for zod / joi / express-validator.
 */

function requireFields(body, fields) {
  const missing = fields.filter(
    (f) => body[f] === undefined || body[f] === null || body[f] === ''
  );
  if (missing.length) {
    throw ApiError.badRequest(`Missing required field(s): ${missing.join(', ')}`);
  }
}

function isEmail(value) {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function toPositiveInt(value, fieldName) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    throw ApiError.badRequest(`"${fieldName}" must be a positive integer`);
  }
  return n;
}

function toNonNegativeNumber(value, fieldName) {
  const n = Number(value);
  if (Number.isNaN(n) || n < 0) {
    throw ApiError.badRequest(`"${fieldName}" must be a number >= 0`);
  }
  return n;
}

function toFutureDate(value, fieldName) {
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) {
    throw ApiError.badRequest(`"${fieldName}" must be a valid date/datetime`);
  }
  if (time < Date.now()) {
    throw ApiError.badRequest(`"${fieldName}" must be in the future`);
  }
  return new Date(time).toISOString();
}

module.exports = {
  requireFields,
  isEmail,
  toPositiveInt,
  toNonNegativeNumber,
  toFutureDate,
};
