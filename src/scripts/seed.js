'use strict';

/**
 * Optional seed script for demos. Spins up the app in-process and issues real
 * HTTP requests against it so you get a populated system plus visible job
 * logs without typing curl commands. Run with: `npm run seed`.
 */
const { createApp } = require('../app');
const config = require('../config');

const app = createApp();
const server = app.listen(0); // ephemeral port
const base = () => `http://localhost:${server.address().port}`;

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(base() + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(`${method} ${path} -> ${res.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

async function main() {
  console.log('--- Seeding demo data ---\n');

  // 1. Register an organizer and a couple of customers.
  const organizer = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Olivia Organizer', email: 'olivia@events.com', password: 'pass123', role: 'organizer' },
  });
  const alice = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Alice Customer', email: 'alice@mail.com', password: 'pass123', role: 'customer' },
  });
  const bob = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Bob Customer', email: 'bob@mail.com', password: 'pass123', role: 'customer' },
  });
  console.log('Registered: 1 organizer, 2 customers');

  // 2. Organizer creates an event.
  const inOneWeek = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  const { event } = await api('/api/events', {
    method: 'POST',
    token: organizer.token,
    body: {
      title: 'Tech Conference 2026',
      description: 'A day of talks on backend systems.',
      venue: 'Bangalore Convention Centre',
      startsAt: inOneWeek,
      totalTickets: 100,
      price: 25,
    },
  });
  console.log(`Created event: ${event.title} (${event.id})`);

  // 3. Customers book tickets -> triggers booking.confirmation jobs.
  await api(`/api/events/${event.id}/bookings`, {
    method: 'POST', token: alice.token, body: { quantity: 2 },
  });
  await api(`/api/events/${event.id}/bookings`, {
    method: 'POST', token: bob.token, body: { quantity: 3 },
  });
  console.log('Alice booked 2, Bob booked 3 tickets');

  // 4. Organizer updates the event -> triggers event.update.notification job.
  await api(`/api/events/${event.id}`, {
    method: 'PUT', token: organizer.token,
    body: { venue: 'Hyderabad International Convention Centre', price: 30 },
  });
  console.log('Organizer updated event venue & price');

  // Give the async jobs a moment to flush their console logs, then exit.
  await new Promise((r) => setTimeout(r, 1200));
  console.log('\n--- Seed complete ---');
  server.close();
}

main().catch((err) => {
  console.error(err);
  server.close();
  process.exit(1);
});
