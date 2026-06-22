'use strict';

const ApiError = require('../utils/ApiError');

// 404 fallback for unmatched routes.
function notFoundHandler(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

// Central error handler — must keep the 4-arg signature for Express.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  const statusCode = err.statusCode || 500;
  const isServerError = statusCode >= 500;

  if (isServerError) {
    // Log full stack for unexpected failures; never leak internals to client.
    console.error('[error]', err);
  }

  res.status(statusCode).json({
    error: {
      message: isServerError ? 'Internal server error' : err.message,
      ...(err.details ? { details: err.details } : {}),
    },
  });
}

module.exports = { notFoundHandler, errorHandler };
