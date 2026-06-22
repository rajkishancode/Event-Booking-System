'use strict';

const jwt = require('jsonwebtoken');
const config = require('../config');
const store = require('../data/store');
const ApiError = require('../utils/ApiError');

/**
 * Authentication middleware — verifies the Bearer JWT and attaches the live
 * user record to `req.user`. Any route mounted behind this requires a valid
 * token.
 */
function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(ApiError.unauthorized('Missing or malformed Authorization header'));
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwt.secret);
  } catch (err) {
    return next(ApiError.unauthorized('Invalid or expired token'));
  }

  const user = store.findUserById(payload.sub);
  if (!user) {
    return next(ApiError.unauthorized('User no longer exists'));
  }

  req.user = user;
  next();
}

/**
 * Authorization middleware factory — Role-Based Access Control.
 * Usage: router.post('/', authenticate, authorize('organizer'), handler)
 */
function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized());
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        ApiError.forbidden(
          `This action requires role: ${allowedRoles.join(' or ')}. Your role: ${req.user.role}.`
        )
      );
    }
    next();
  };
}

module.exports = { authenticate, authorize };
