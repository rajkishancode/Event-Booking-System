'use strict';

const path = require('path');
const express = require('express');
const authRoutes = require('./routes/authRoutes');
const eventRoutes = require('./routes/eventRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const { queue } = require('./queue');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

/**
 * Builds and returns the Express app (without starting the server). Keeping
 * this separate from server.js makes the app importable in tests.
 */
function createApp() {
  const app = express();

  app.use(express.json());

  // Tiny request logger so the demo shows traffic in the console.
  app.use((req, _res, next) => {
    console.log(`[http] ${req.method} ${req.url}`);
    next();
  });

  // Serve the single-page web UI (public/index.html) at the root.
  app.use(express.static(path.join(__dirname, '..', 'public')));

  // Health / queue introspection.
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', queue: queue.stats() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/bookings', bookingRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
