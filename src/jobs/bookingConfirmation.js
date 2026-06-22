'use strict';

const config = require('../config');

const JOB_BOOKING_CONFIRMATION = 'booking.confirmation';

/**
 * Background Task 1 — Booking Confirmation.
 *
 * Triggered after a customer successfully books tickets. In a real system this
 * would render an email template and hand it to an email provider (SES,
 * SendGrid, ...). For this assignment we simulate that with a console log,
 * plus a small artificial delay to make the async, off-request-thread nature
 * observable in the logs.
 */
async function bookingConfirmationHandler(data) {
  const { customerEmail, customerName, eventTitle, quantity, totalPrice, bookingId } = data;

  await sleep(config.jobs.simulatedLatencyMs);

  console.log(
    [
      '',
      '📧 [JOB: booking.confirmation] Sending booking confirmation email',
      `    To       : ${customerName} <${customerEmail}>`,
      `    Booking  : ${bookingId}`,
      `    Event    : ${eventTitle}`,
      `    Tickets  : ${quantity}`,
      `    Total    : $${totalPrice}`,
      '    Status   : ✅ email "sent"',
      '',
    ].join('\n')
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { bookingConfirmationHandler, JOB_BOOKING_CONFIRMATION };
