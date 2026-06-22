'use strict';

const config = require('../config');
const store = require('../data/store');

const JOB_EVENT_UPDATE_NOTIFICATION = 'event.update.notification';

/**
 * Background Task 2 — Event Update Notification.
 *
 * Triggered when an organizer updates an event. Notifies every customer who
 * holds a confirmed booking for that event. We resolve the recipient list
 * inside the job (not at enqueue time) so the notification reflects the
 * booking state at the moment the job runs, and so the triggering request
 * stays cheap.
 *
 * Simulated with console logs (one line per recipient).
 */
async function eventUpdateNotificationHandler(data) {
  const { eventId, eventTitle, changedFields } = data;

  await sleep(config.jobs.simulatedLatencyMs);

  const recipients = store.listConfirmedCustomersForEvent(eventId);

  console.log(
    `\n🔔 [JOB: event.update.notification] Event "${eventTitle}" (${eventId}) was updated ` +
      `[changed: ${changedFields.join(', ') || 'n/a'}]. Notifying ${recipients.length} customer(s):`
  );

  if (recipients.length === 0) {
    console.log('    (no customers have booked this event yet — nothing to send)\n');
    return;
  }

  for (const customer of recipients) {
    console.log(
      `    → ✉️  notifying ${customer.name} <${customer.email}>: details for "${eventTitle}" have changed.`
    );
  }
  console.log('');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { eventUpdateNotificationHandler, JOB_EVENT_UPDATE_NOTIFICATION };
