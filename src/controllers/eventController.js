'use strict';

const store = require('../data/store');
const ApiError = require('../utils/ApiError');
const {
  requireFields,
  toPositiveInt,
  toNonNegativeNumber,
  toFutureDate,
} = require('../utils/validation');
const { queue, JOB_EVENT_UPDATE_NOTIFICATION } = require('../queue');

// Fields a customer/public viewer is allowed to update via PUT.
const UPDATABLE_FIELDS = ['title', 'description', 'venue', 'startsAt', 'totalTickets', 'price'];

function ensureEventOrThrow(id) {
  const event = store.getEvent(id);
  if (!event) throw ApiError.notFound('Event not found');
  return event;
}

function ensureOwnership(event, user) {
  if (event.organizerId !== user.id) {
    throw ApiError.forbidden('You can only manage events you organize');
  }
}

/**
 * POST /api/events  (organizer only)
 */
async function createEvent(req, res) {
  requireFields(req.body, ['title', 'startsAt', 'totalTickets', 'price']);

  const event = store.createEvent({
    organizerId: req.user.id,
    title: String(req.body.title).trim(),
    description: req.body.description,
    venue: req.body.venue,
    startsAt: toFutureDate(req.body.startsAt, 'startsAt'),
    totalTickets: toPositiveInt(req.body.totalTickets, 'totalTickets'),
    price: toNonNegativeNumber(req.body.price, 'price'),
  });

  res.status(201).json({ event });
}

/**
 * GET /api/events  (any authenticated user)
 * Query: ?search=&upcomingOnly=true&page=1&limit=20&mine=true
 */
async function listEvents(req, res) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

  const result = store.listEvents({
    search: req.query.search,
    upcomingOnly: req.query.upcomingOnly === 'true',
    // Organizers can pass ?mine=true to see only their own events.
    organizerId: req.query.mine === 'true' ? req.user.id : undefined,
    page,
    limit,
  });

  res.json({
    events: result.items,
    pagination: {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: Math.ceil(result.total / result.limit),
    },
  });
}

/**
 * GET /api/events/:id  (any authenticated user)
 */
async function getEvent(req, res) {
  const event = ensureEventOrThrow(req.params.id);
  res.json({ event });
}

/**
 * PUT /api/events/:id  (organizer + owner only)
 * Triggers Background Task 2 (event update notification) on success.
 */
async function updateEvent(req, res) {
  const event = ensureEventOrThrow(req.params.id);
  ensureOwnership(event, req.user);

  const patch = {};
  const changedFields = [];

  for (const field of UPDATABLE_FIELDS) {
    if (req.body[field] === undefined) continue;

    let value = req.body[field];
    if (field === 'startsAt') value = toFutureDate(value, 'startsAt');
    if (field === 'price') value = toNonNegativeNumber(value, 'price');
    if (field === 'totalTickets') {
      value = toPositiveInt(value, 'totalTickets');
      // Keep availableTickets consistent when capacity changes.
      const sold = event.totalTickets - event.availableTickets;
      if (value < sold) {
        throw ApiError.badRequest(
          `Cannot set totalTickets to ${value}: ${sold} ticket(s) already sold`
        );
      }
      patch.availableTickets = value - sold;
    }
    patch[field] = value;
    changedFields.push(field);
  }

  if (changedFields.length === 0) {
    throw ApiError.badRequest(
      `Provide at least one field to update (${UPDATABLE_FIELDS.join(', ')})`
    );
  }

  const updated = store.updateEvent(event.id, patch);

  // Fire-and-forget background notification to all booked customers.
  queue.enqueue(JOB_EVENT_UPDATE_NOTIFICATION, {
    eventId: updated.id,
    eventTitle: updated.title,
    changedFields,
  });

  res.json({ event: updated, notification: 'queued' });
}

/**
 * DELETE /api/events/:id  (organizer + owner only)
 */
async function deleteEvent(req, res) {
  const event = ensureEventOrThrow(req.params.id);
  ensureOwnership(event, req.user);
  store.deleteEvent(event.id);
  res.status(204).send();
}

/**
 * GET /api/events/:id/bookings  (organizer + owner only)
 * Lets an organizer see who booked their event.
 */
async function listEventBookings(req, res) {
  const event = ensureEventOrThrow(req.params.id);
  ensureOwnership(event, req.user);

  const bookings = store.listBookingsByEvent(event.id).map((b) => {
    const customer = store.findUserById(b.customerId);
    return {
      ...b,
      customer: customer
        ? { id: customer.id, name: customer.name, email: customer.email }
        : null,
    };
  });

  res.json({
    event: { id: event.id, title: event.title },
    totalBookings: bookings.length,
    ticketsSold: event.totalTickets - event.availableTickets,
    bookings,
  });
}

module.exports = {
  createEvent,
  listEvents,
  getEvent,
  updateEvent,
  deleteEvent,
  listEventBookings,
};
