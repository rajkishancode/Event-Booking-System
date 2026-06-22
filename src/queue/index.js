'use strict';

const JobQueue = require('./JobQueue');
const config = require('../config');
const {
  bookingConfirmationHandler,
  JOB_BOOKING_CONFIRMATION,
} = require('../jobs/bookingConfirmation');
const {
  eventUpdateNotificationHandler,
  JOB_EVENT_UPDATE_NOTIFICATION,
} = require('../jobs/eventUpdateNotification');

/**
 * Singleton queue instance with all job handlers wired up. Controllers import
 * this and call `queue.enqueue(TYPE, data)`.
 */
const queue = new JobQueue({
  concurrency: config.jobs.concurrency,
  maxAttempts: config.jobs.maxAttempts,
});

queue.register(JOB_BOOKING_CONFIRMATION, bookingConfirmationHandler);
queue.register(JOB_EVENT_UPDATE_NOTIFICATION, eventUpdateNotificationHandler);

module.exports = {
  queue,
  JOB_BOOKING_CONFIRMATION,
  JOB_EVENT_UPDATE_NOTIFICATION,
};
