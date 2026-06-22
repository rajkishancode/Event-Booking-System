'use strict';

/**
 * Centralized configuration. Everything has a sane default so the app boots
 * with zero setup (`npm start`). Override via environment variables / .env.
 *
 * We deliberately avoid pulling in `dotenv` to keep the dependency surface
 * minimal; if a real .env file is present the user can load it via
 * `node --env-file=.env src/server.js` (Node 20+).
 */
const config = {
  port: parseInt(process.env.PORT, 10) || 4000,
  jwt: {
    secret: process.env.JWT_SECRET || 'super-secret-change-me',
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  },
  jobs: {
    // How many queue items are processed concurrently by the in-memory worker.
    concurrency: parseInt(process.env.JOB_CONCURRENCY, 10) || 2,
    // Simulated processing latency (ms) so the async nature is visible in logs.
    simulatedLatencyMs: parseInt(process.env.JOB_LATENCY_MS, 10) || 300,
    maxAttempts: parseInt(process.env.JOB_MAX_ATTEMPTS, 10) || 3,
  },
};

module.exports = config;
