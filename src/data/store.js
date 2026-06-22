'use strict';

/**
 * In-memory data store.
 *
 * The assignment allows any persistence mechanism; we use plain in-memory
 * collections (Maps) to keep the project zero-dependency and one-command
 * runnable. Swapping this module for a real DB (Postgres, Mongo, ...) would
 * not require touching the controllers, since all data access is funnelled
 * through the small repository functions exported here.
 *
 * NOTE: Node.js executes our request handlers on a single thread, so the
 * read-modify-write sequences below (e.g. decrementing available tickets)
 * are atomic with respect to each other — there is no interleaving in the
 * middle of a synchronous function. That is what makes overbooking
 * prevention safe without explicit locks in this implementation.
 */

const { randomUUID } = require('crypto');

const users = new Map(); // id -> user
const events = new Map(); // id -> event
const bookings = new Map(); // id -> booking

// Secondary index for quick lookups by email (unique).
const usersByEmail = new Map(); // emailLower -> userId

const ROLES = Object.freeze({
  ORGANIZER: 'organizer',
  CUSTOMER: 'customer',
});

const BOOKING_STATUS = Object.freeze({
  CONFIRMED: 'confirmed',
  CANCELLED: 'cancelled',
});

/* ----------------------------- Users ----------------------------- */

function createUser({ name, email, passwordHash, role }) {
  const id = randomUUID();
  const user = {
    id,
    name,
    email,
    passwordHash,
    role,
    createdAt: new Date().toISOString(),
  };
  users.set(id, user);
  usersByEmail.set(email.toLowerCase(), id);
  return user;
}

function findUserByEmail(email) {
  const id = usersByEmail.get(String(email).toLowerCase());
  return id ? users.get(id) : undefined;
}

function findUserById(id) {
  return users.get(id);
}

/* ----------------------------- Events ----------------------------- */

function createEvent({
  organizerId,
  title,
  description,
  venue,
  startsAt,
  totalTickets,
  price,
}) {
  const id = randomUUID();
  const now = new Date().toISOString();
  const event = {
    id,
    organizerId,
    title,
    description: description || '',
    venue: venue || '',
    startsAt, // ISO string
    totalTickets,
    availableTickets: totalTickets,
    price,
    createdAt: now,
    updatedAt: now,
  };
  events.set(id, event);
  return event;
}

function getEvent(id) {
  return events.get(id);
}

function updateEvent(id, patch) {
  const event = events.get(id);
  if (!event) return undefined;
  Object.assign(event, patch, { updatedAt: new Date().toISOString() });
  return event;
}

function deleteEvent(id) {
  return events.delete(id);
}

/**
 * List events with optional filtering, sorting and pagination.
 * Returns { items, total, page, limit }.
 */
function listEvents({ organizerId, search, upcomingOnly, page = 1, limit = 20 } = {}) {
  let items = Array.from(events.values());

  if (organizerId) {
    items = items.filter((e) => e.organizerId === organizerId);
  }
  if (search) {
    const q = search.toLowerCase();
    items = items.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.venue.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q)
    );
  }
  if (upcomingOnly) {
    const now = Date.now();
    items = items.filter((e) => new Date(e.startsAt).getTime() >= now);
  }

  // Soonest events first.
  items.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));

  const total = items.length;
  const start = (page - 1) * limit;
  const paged = items.slice(start, start + limit);

  return { items: paged, total, page, limit };
}

/* ---------------------------- Bookings ---------------------------- */

function createBooking({ eventId, customerId, quantity, unitPrice }) {
  const id = randomUUID();
  const booking = {
    id,
    eventId,
    customerId,
    quantity,
    unitPrice,
    totalPrice: Number((unitPrice * quantity).toFixed(2)),
    status: BOOKING_STATUS.CONFIRMED,
    createdAt: new Date().toISOString(),
  };
  bookings.set(id, booking);
  return booking;
}

function getBooking(id) {
  return bookings.get(id);
}

function updateBooking(id, patch) {
  const booking = bookings.get(id);
  if (!booking) return undefined;
  Object.assign(booking, patch);
  return booking;
}

function listBookingsByCustomer(customerId) {
  return Array.from(bookings.values())
    .filter((b) => b.customerId === customerId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function listBookingsByEvent(eventId, { activeOnly = false } = {}) {
  return Array.from(bookings.values())
    .filter(
      (b) =>
        b.eventId === eventId &&
        (!activeOnly || b.status === BOOKING_STATUS.CONFIRMED)
    )
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

/**
 * Returns the distinct set of customer ids who hold a confirmed booking for
 * the given event. Used by the event-update notification job.
 */
function listConfirmedCustomersForEvent(eventId) {
  const ids = new Set();
  for (const b of bookings.values()) {
    if (b.eventId === eventId && b.status === BOOKING_STATUS.CONFIRMED) {
      ids.add(b.customerId);
    }
  }
  return Array.from(ids).map((id) => users.get(id)).filter(Boolean);
}

/* --------------------------- Test helpers -------------------------- */

function _reset() {
  users.clear();
  events.clear();
  bookings.clear();
  usersByEmail.clear();
}

module.exports = {
  ROLES,
  BOOKING_STATUS,
  // users
  createUser,
  findUserByEmail,
  findUserById,
  // events
  createEvent,
  getEvent,
  updateEvent,
  deleteEvent,
  listEvents,
  // bookings
  createBooking,
  getBooking,
  updateBooking,
  listBookingsByCustomer,
  listBookingsByEvent,
  listConfirmedCustomersForEvent,
  // test
  _reset,
};
