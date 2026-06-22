'use strict';

/**
 * Integration tests using Node's built-in test runner (`node --test`) and the
 * global fetch — no extra test dependencies. Covers auth, RBAC, the full
 * booking flow, and overbooking prevention.
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');

const { createApp } = require('../src/app');
const store = require('../src/data/store');

let server;
let base;

before(() => {
  server = createApp().listen(0);
  base = `http://localhost:${server.address().port}`;
});

after(() => server.close());

beforeEach(() => store._reset());

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

function futureDate(days = 7) {
  return new Date(Date.now() + days * 86400000).toISOString();
}

async function makeOrganizer() {
  const { body } = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Org', email: `org${Math.random()}@x.com`, password: 'pass123', role: 'organizer' },
  });
  return body.token;
}

async function makeCustomer(label = 'cust') {
  const { body } = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Cust', email: `${label}${Math.random()}@x.com`, password: 'pass123', role: 'customer' },
  });
  return body.token;
}

async function makeEvent(token, overrides = {}) {
  const { body } = await api('/api/events', {
    method: 'POST',
    token,
    body: { title: 'Event', startsAt: futureDate(), totalTickets: 10, price: 5, ...overrides },
  });
  return body.event;
}

test('register returns a token and never leaks the password hash', async () => {
  const { status, body } = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'A', email: 'a@x.com', password: 'pass123', role: 'customer' },
  });
  assert.equal(status, 201);
  assert.ok(body.token);
  assert.equal(body.user.passwordHash, undefined);
});

test('rejects duplicate email registration', async () => {
  await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'A', email: 'dup@x.com', password: 'pass123', role: 'customer' },
  });
  const { status } = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'B', email: 'dup@x.com', password: 'pass123', role: 'customer' },
  });
  assert.equal(status, 409);
});

test('login fails with wrong password', async () => {
  await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'A', email: 'l@x.com', password: 'pass123', role: 'customer' },
  });
  const { status } = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'l@x.com', password: 'wrong' },
  });
  assert.equal(status, 401);
});

test('unauthenticated requests are rejected', async () => {
  const { status } = await api('/api/events');
  assert.equal(status, 401);
});

test('customers cannot create events (RBAC)', async () => {
  const token = await makeCustomer();
  const { status } = await api('/api/events', {
    method: 'POST',
    token,
    body: { title: 'X', startsAt: futureDate(), totalTickets: 5, price: 1 },
  });
  assert.equal(status, 403);
});

test('organizers cannot book tickets (RBAC)', async () => {
  const orgToken = await makeOrganizer();
  const event = await makeEvent(orgToken);
  const { status } = await api(`/api/events/${event.id}/bookings`, {
    method: 'POST',
    token: orgToken,
    body: { quantity: 1 },
  });
  assert.equal(status, 403);
});

test('an organizer cannot update another organizer\'s event', async () => {
  const orgA = await makeOrganizer();
  const orgB = await makeOrganizer();
  const event = await makeEvent(orgA);
  const { status } = await api(`/api/events/${event.id}`, {
    method: 'PUT',
    token: orgB,
    body: { price: 99 },
  });
  assert.equal(status, 403);
});

test('full booking flow decrements inventory and records the booking', async () => {
  const orgToken = await makeOrganizer();
  const custToken = await makeCustomer();
  const event = await makeEvent(orgToken, { totalTickets: 10 });

  const { status, body } = await api(`/api/events/${event.id}/bookings`, {
    method: 'POST',
    token: custToken,
    body: { quantity: 4 },
  });
  assert.equal(status, 201);
  assert.equal(body.booking.quantity, 4);
  assert.equal(body.booking.totalPrice, 20);

  const { body: refreshed } = await api(`/api/events/${event.id}`, { token: custToken });
  assert.equal(refreshed.event.availableTickets, 6);

  const { body: mine } = await api('/api/bookings', { token: custToken });
  assert.equal(mine.totalBookings, 1);
});

test('overbooking is prevented', async () => {
  const orgToken = await makeOrganizer();
  const custToken = await makeCustomer();
  const event = await makeEvent(orgToken, { totalTickets: 3 });

  const { status } = await api(`/api/events/${event.id}/bookings`, {
    method: 'POST',
    token: custToken,
    body: { quantity: 5 },
  });
  assert.equal(status, 409);
});

test('concurrent bookings never oversell', async () => {
  const orgToken = await makeOrganizer();
  const event = await makeEvent(orgToken, { totalTickets: 5 });

  // 10 customers each try to grab 1 of only 5 tickets, all at once.
  const customers = await Promise.all(
    Array.from({ length: 10 }, (_, i) => makeCustomer(`c${i}`))
  );
  const results = await Promise.all(
    customers.map((token) =>
      api(`/api/events/${event.id}/bookings`, { method: 'POST', token, body: { quantity: 1 } })
    )
  );
  const success = results.filter((r) => r.status === 201).length;
  assert.equal(success, 5, 'exactly the 5 available tickets should be sold');

  const { body } = await api(`/api/events/${event.id}`, { token: orgToken });
  assert.equal(body.event.availableTickets, 0);
});

test('cancelling a booking releases tickets back to inventory', async () => {
  const orgToken = await makeOrganizer();
  const custToken = await makeCustomer();
  const event = await makeEvent(orgToken, { totalTickets: 5 });

  const { body } = await api(`/api/events/${event.id}/bookings`, {
    method: 'POST',
    token: custToken,
    body: { quantity: 2 },
  });
  await api(`/api/bookings/${body.booking.id}/cancel`, { method: 'POST', token: custToken });

  const { body: refreshed } = await api(`/api/events/${event.id}`, { token: custToken });
  assert.equal(refreshed.event.availableTickets, 5);
});

test('organizer can list bookings for their event', async () => {
  const orgToken = await makeOrganizer();
  const custToken = await makeCustomer();
  const event = await makeEvent(orgToken, { totalTickets: 5 });
  await api(`/api/events/${event.id}/bookings`, {
    method: 'POST',
    token: custToken,
    body: { quantity: 2 },
  });

  const { status, body } = await api(`/api/events/${event.id}/bookings`, { token: orgToken });
  assert.equal(status, 200);
  assert.equal(body.totalBookings, 1);
  assert.equal(body.ticketsSold, 2);
});
