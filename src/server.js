'use strict';

const { createApp } = require('./app');
const config = require('./config');
const { seedDemoData } = require('./data/seedDemo');

const app = createApp();

// Pre-populate demo accounts so there are always login credentials available.
// Set SEED_DEMO=false to start with an empty system instead.
if (process.env.SEED_DEMO !== 'false') {
  seedDemoData();
}

app.listen(config.port, () => {
  console.log(`\n🎟️  Event Booking System API running on http://localhost:${config.port}`);
  console.log(`    Web UI:       http://localhost:${config.port}`);
  console.log(`    Health check: http://localhost:${config.port}/health`);
  console.log(`    Background job concurrency: ${config.jobs.concurrency}\n`);
});
