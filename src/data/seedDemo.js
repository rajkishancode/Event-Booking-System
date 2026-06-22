'use strict';

const bcrypt = require('bcryptjs');
const store = require('./store');

/**
 * Seeds a few demo accounts + a sample event directly into the in-memory
 * store so the running server always has ready-to-use login credentials.
 *
 * Called from server.js on startup. Idempotent: does nothing if the demo
 * organizer already exists. Skipped automatically during tests (which call
 * store._reset()).
 *
 * Demo credentials (password is the same for all): "pass123"
 *   - olivia@events.com   (organizer)
 *   - alice@mail.com      (customer)
 *   - bob@mail.com        (customer)
 */
function seedDemoData() {
  if (store.findUserByEmail('olivia@events.com')) return; // already seeded

  const passwordHash = bcrypt.hashSync('pass123', 10);

  const olivia = store.createUser({
    name: 'Olivia Organizer',
    email: 'olivia@events.com',
    passwordHash,
    role: store.ROLES.ORGANIZER,
  });
  const alice = store.createUser({
    name: 'Alice Customer',
    email: 'alice@mail.com',
    passwordHash,
    role: store.ROLES.CUSTOMER,
  });
  store.createUser({
    name: 'Bob Customer',
    email: 'bob@mail.com',
    passwordHash,
    role: store.ROLES.CUSTOMER,
  });

  // A sample upcoming event so customers see something to book immediately.
  const inOneWeek = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  const event = store.createEvent({
    organizerId: olivia.id,
    title: 'Tech Conference 2026',
    description: 'A full day of talks on backend systems and scaling.',
    venue: 'Bangalore Convention Centre',
    startsAt: inOneWeek,
    totalTickets: 100,
    price: 25,
  });

  // Give Alice an existing booking so "View bookings" / notifications have data.
  store.updateEvent(event.id, { availableTickets: event.availableTickets - 2 });
  store.createBooking({
    eventId: event.id,
    customerId: alice.id,
    quantity: 2,
    unitPrice: event.price,
  });

  console.log('🌱 Demo data seeded. Login with:');
  console.log('   Organizer → olivia@events.com / pass123');
  console.log('   Customer  → alice@mail.com    / pass123');
  console.log('   Customer  → bob@mail.com      / pass123\n');
}

module.exports = { seedDemoData };
