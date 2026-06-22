'use strict';

const store = require('../data/store');
const ApiError = require('../utils/ApiError');
const { toPositiveInt } = require('../utils/validation');
const { queue, JOB_BOOKING_CONFIRMATION } = require('../queue');

const { BOOKING_STATUS } = store;

/**
 * POST /api/events/:id/bookings  (customer only)
 * Body: { quantity }
 * Triggers Background Task 1 (booking confirmation) on success.
 */
async function createBooking(req, res) {
  const event = store.getEvent(req.params.id);
  if (!event) throw ApiError.notFound('Event not found');

  const quantity = toPositiveInt(req.body.quantity ?? 1, 'quantity');

  // Don't allow booking events that have already started.
  if (new Date(event.startsAt).getTime() < Date.now()) {
    throw ApiError.badRequest('This event has already started; booking is closed');
  }

  // --- Critical section -------------------------------------------------
  // Node runs this synchronously start-to-finish (no await in between), so
  // the check-then-decrement cannot interleave with another request. This is
  // what prevents overbooking without an explicit lock.
  if (event.availableTickets < quantity) {
    throw ApiError.conflict(
      `Only ${event.availableTickets} ticket(s) left for "${event.title}"`
    );
  }
  store.updateEvent(event.id, {
    availableTickets: event.availableTickets - quantity,
  });
  const booking = store.createBooking({
    eventId: event.id,
    customerId: req.user.id,
    quantity,
    unitPrice: event.price,
  });
  // --- End critical section --------------------------------------------

  // Fire-and-forget confirmation email — request returns without waiting.
  queue.enqueue(JOB_BOOKING_CONFIRMATION, {
    bookingId: booking.id,
    customerName: req.user.name,
    customerEmail: req.user.email,
    eventTitle: event.title,
    quantity,
    totalPrice: booking.totalPrice,
  });

  res.status(201).json({ booking, confirmationEmail: 'queued' });
}

/**
 * GET /api/bookings  (customer only) — the caller's own bookings.
 */
async function listMyBookings(req, res) {
  const bookings = store.listBookingsByCustomer(req.user.id).map((b) => {
    const event = store.getEvent(b.eventId);
    return {
      ...b,
      event: event
        ? { id: event.id, title: event.title, startsAt: event.startsAt, venue: event.venue }
        : { id: b.eventId, deleted: true },
    };
  });
  res.json({ totalBookings: bookings.length, bookings });
}

/**
 * GET /api/bookings/:id  (customer only, owner)
 */
async function getMyBooking(req, res) {
  const booking = store.getBooking(req.params.id);
  if (!booking || booking.customerId !== req.user.id) {
    throw ApiError.notFound('Booking not found');
  }
  res.json({ booking });
}

/**
 * POST /api/bookings/:id/cancel  (customer only, owner)
 * Releases the tickets back to the event.
 */
async function cancelBooking(req, res) {
  const booking = store.getBooking(req.params.id);
  if (!booking || booking.customerId !== req.user.id) {
    throw ApiError.notFound('Booking not found');
  }
  if (booking.status === BOOKING_STATUS.CANCELLED) {
    throw ApiError.conflict('Booking is already cancelled');
  }

  store.updateBooking(booking.id, { status: BOOKING_STATUS.CANCELLED });

  // Return the tickets to inventory if the event still exists.
  const event = store.getEvent(booking.eventId);
  if (event) {
    store.updateEvent(event.id, {
      availableTickets: event.availableTickets + booking.quantity,
    });
  }

  res.json({ booking: store.getBooking(booking.id) });
}

module.exports = { createBooking, listMyBookings, getMyBooking, cancelBooking };
