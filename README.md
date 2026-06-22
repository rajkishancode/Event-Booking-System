# 🎟️ Event Booking System — Backend API

A REST API for an event booking platform with two roles — **Event Organizers**
and **Customers** — plus role-based access control and asynchronous background
jobs for booking confirmations and event-update notifications.

Built with **Node.js + Express**, zero external infrastructure (no DB server,
no Redis). It boots with a single command and is fully testable.

---

## Table of contents
1. [Quick start](#quick-start)
2. [Roles & permissions](#roles--permissions)
3. [API reference](#api-reference)
4. [Background jobs](#background-jobs)
5. [Architecture](#architecture)
6. [Design decisions](#design-decisions)
7. [Testing](#testing)
8. [Project structure](#project-structure)

---

## Quick start

> Requires Node.js 18+ (uses the built-in `fetch` and `node --test`). Developed on Node 20.

```bash
npm install

# Option A — start the server, then drive it yourself (curl / requests.http)
npm start                 # http://localhost:4000

# Option B — one-shot scripted demo that registers users, creates an event,
# books tickets and updates the event, so you can watch BOTH background jobs
# fire in the console. Great for the demo video.
npm run seed

# Run the automated test suite (auth, RBAC, booking flow, overbooking)
npm test
```

There is **no configuration required**. All settings have defaults (see
`.env.example`); override them with environment variables if you wish.

A ready-to-run set of requests lives in [`requests.http`](./requests.http)
(works with the VS Code *REST Client* extension).

---

## Roles & permissions

| Action                                   | Customer | Organizer | Notes |
|------------------------------------------|:--------:|:---------:|-------|
| Register / login                         | ✅       | ✅        | Role chosen at registration |
| Browse / view events                     | ✅       | ✅        | Any authenticated user |
| Create / update / delete event           | ❌       | ✅        | Organizer must **own** the event to update/delete |
| View bookings for an event               | ❌       | ✅ (owner)| Organizer sees who booked their event |
| Book tickets                             | ✅       | ❌        | |
| View / cancel **own** bookings           | ✅       | ❌        | |

Access is enforced by two layers of middleware:
- **`authenticate`** — verifies the JWT and loads the user.
- **`authorize(...roles)`** — RBAC guard; rejects wrong roles with `403`.
- **Ownership checks** — done in the controllers (an organizer can only mutate
  events they created; a customer can only see their own bookings).

---

## API reference

Base URL: `http://localhost:4000`
Auth: send `Authorization: Bearer <token>` (token returned by register/login).

### Auth
| Method | Path                 | Access | Body |
|--------|----------------------|--------|------|
| POST   | `/api/auth/register` | public | `{ name, email, password, role: "organizer"\|"customer" }` |
| POST   | `/api/auth/login`    | public | `{ email, password }` |
| GET    | `/api/auth/me`       | auth   | — |

### Events
| Method | Path                        | Access            | Notes |
|--------|-----------------------------|-------------------|-------|
| POST   | `/api/events`               | organizer         | Create event |
| GET    | `/api/events`               | any auth          | `?search=&upcomingOnly=true&mine=true&page=1&limit=20` |
| GET    | `/api/events/:id`           | any auth          | Single event |
| PUT    | `/api/events/:id`           | organizer (owner) | **Triggers event-update notification job** |
| DELETE | `/api/events/:id`           | organizer (owner) | |
| GET    | `/api/events/:id/bookings`  | organizer (owner) | All bookings for the event |
| POST   | `/api/events/:id/bookings`  | customer          | **Triggers booking-confirmation job** |

### Bookings
| Method | Path                        | Access   | Notes |
|--------|-----------------------------|----------|-------|
| GET    | `/api/bookings`             | customer | The caller's bookings |
| GET    | `/api/bookings/:id`         | customer | Own booking |
| POST   | `/api/bookings/:id/cancel`  | customer | Releases tickets back to the event |

### Misc
| Method | Path       | Notes |
|--------|------------|-------|
| GET    | `/health`  | Status + live background-queue stats |

**Example — book tickets**
```bash
curl -X POST http://localhost:4000/api/events/<EVENT_ID>/bookings \
  -H "Authorization: Bearer <CUSTOMER_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{ "quantity": 2 }'
```
```jsonc
// 201 Created
{
  "booking": {
    "id": "…", "eventId": "…", "customerId": "…",
    "quantity": 2, "unitPrice": 25, "totalPrice": 50,
    "status": "confirmed", "createdAt": "…"
  },
  "confirmationEmail": "queued"   // the email is sent asynchronously
}
```

Errors use a consistent shape: `{ "error": { "message": "...", "details"?: ... } }`.

---

## Background jobs

The assignment requires two async tasks. Both are processed **off the request
thread** by an in-memory job queue (`src/queue/JobQueue.js`) — the HTTP
response returns immediately with `"queued"`, and the job logs to the console
shortly after.

### Task 1 — Booking Confirmation
- **Trigger:** customer successfully books tickets (`POST /api/events/:id/bookings`).
- **Action:** simulates sending a confirmation email via a console log with the
  recipient, event, quantity and total.

```
📧 [JOB: booking.confirmation] Sending booking confirmation email
    To       : Alice Customer <alice@mail.com>
    Booking  : e914d9aa-…
    Event    : Tech Conference 2026
    Tickets  : 2
    Total    : $50
    Status   : ✅ email "sent"
```

### Task 2 — Event Update Notification
- **Trigger:** organizer updates an event (`PUT /api/events/:id`).
- **Action:** finds every customer with a confirmed booking for that event and
  logs a notification for each.

```
🔔 [JOB: event.update.notification] Event "Tech Conference 2026" (…) was updated
   [changed: venue, price]. Notifying 2 customer(s):
    → ✉️  notifying Alice Customer <alice@mail.com>: details have changed.
    → ✉️  notifying Bob Customer <bob@mail.com>: details have changed.
```

---

## Architecture

```
HTTP request
   │
   ▼
[ express.json ] → [ request logger ]
   │
   ▼
Router ──► authenticate (JWT) ──► authorize (role) ──► Controller
                                                          │
                                  ┌───────────────────────┼─────────────────────┐
                                  ▼                        ▼                     ▼
                            data/store.js           queue.enqueue(...)   res.json(...)
                         (in-memory repos)                 │            (returns immediately)
                                                           ▼
                                                  JobQueue workers (async)
                                                           │
                                                           ▼
                                        console "email"/"notification" logs
```

Layers are deliberately separated so each piece is swappable:
**routes** (wiring + RBAC) → **controllers** (request/response + validation) →
**store** (data access) and **queue** (async work).

---

## Design decisions

Every notable choice and its rationale:

1. **Node.js + Express.** Minimal, ubiquitous, and ideal for a small REST API
   with clearly separated middleware layers for auth and RBAC.

2. **In-memory data store (no DB server).** The assignment allows any
   persistence mechanism. All data access is funnelled through small repository
   functions in `src/data/store.js`, so the storage engine is a single
   swap-point — replacing it with Postgres/Mongo would not touch the
   controllers. Trade-off: **data resets on restart**, which is fine for a demo
   and keeps the project to one command with no Docker/Redis.

3. **In-memory async job queue (no Redis/BullMQ/Celery).** Same reasoning —
   "any async mechanism" is permitted, and a real broker would break the
   zero-setup goal. `JobQueue` still mirrors the semantics that matter:
   non-blocking `enqueue()`, bounded **concurrency**, **retries with backoff**,
   and per-type **handlers**. Producers call `queue.enqueue(TYPE, data)`, so
   migrating to a distributed queue later means changing only `src/queue/`.

4. **JWT (stateless) authentication.** No server-side session store needed; the
   token carries the user id and role. `bcryptjs` hashes passwords (never
   stored or returned in plaintext).

5. **Two-layer access control.** `authenticate` (identity) and
   `authorize(...roles)` (RBAC) are separate, composable middlewares.
   Resource **ownership** is checked in controllers because it depends on data,
   not just the role — e.g. an organizer may hold the `organizer` role yet still
   not own a given event.

6. **Overbooking prevention without locks.** Ticket availability is checked and
   decremented inside a single synchronous block in the booking controller.
   Node's single-threaded model guarantees no interleaving mid-function, so
   concurrent requests can't oversell. This is verified by a test that fires 10
   simultaneous bookings at a 5-ticket event and asserts exactly 5 succeed.
   (A real multi-process deployment would use a DB transaction / `SELECT … FOR
   UPDATE` or an atomic decrement — noted as the production equivalent.)

7. **Recipients resolved at job-run time, not enqueue time.** The event-update
   job looks up booked customers when it executes, so the notification reflects
   the latest booking state and keeps the triggering request lightweight.

8. **Capacity edits stay consistent.** Updating `totalTickets` recomputes
   `availableTickets` from tickets already sold and refuses to drop capacity
   below the number sold.

9. **Booking cancellation returns inventory.** Cancelling flips the booking
   status and credits the tickets back to the event.

10. **Consistent error contract + centralized handler.** Controllers throw
    typed `ApiError`s; one error middleware formats them and hides internal
    details on `5xx`. An `asyncHandler` wrapper forwards async rejections so the
    process never crashes on an unhandled promise.

11. **Validation kept dependency-free.** Small helpers in
    `src/utils/validation.js` cover required fields, email format, positive
    integers and future dates. For a larger system this would move to
    `zod`/`joi`.

12. **Tests use only built-ins.** `node --test` + global `fetch` — no Jest, no
    Supertest — so `npm test` runs with zero extra dependencies.

### Possible next steps (out of scope here)
Swap the store for Postgres (Prisma) and the queue for BullMQ; add refresh
tokens & rate limiting; pagination cursors; OpenAPI/Swagger spec; Dockerfile.

---

## Testing

```bash
npm test
```

Covered scenarios (`tests/api.test.js`):
- Registration returns a token and never leaks the password hash
- Duplicate email rejected; wrong password rejected
- Unauthenticated access blocked
- **RBAC:** customers can't create events; organizers can't book; organizers
  can't modify another organizer's event
- Full booking flow decrements inventory and records the booking
- Overbooking rejected
- **Concurrency:** 10 simultaneous bookings on a 5-ticket event sell exactly 5
- Cancellation releases tickets
- Organizer can list their event's bookings

---

## Project structure

```
src/
  config/            # env-driven config with safe defaults
  data/store.js      # in-memory repositories (users, events, bookings)
  queue/
    JobQueue.js      # generic in-memory async queue (concurrency + retries)
    index.js         # singleton queue with handlers registered
  jobs/
    bookingConfirmation.js       # Background Task 1
    eventUpdateNotification.js   # Background Task 2
  middleware/
    auth.js          # authenticate + authorize (RBAC)
    errorHandler.js  # 404 + central error formatter
  controllers/       # auth, events, bookings
  routes/            # auth, events, bookings (RBAC wiring)
  utils/             # ApiError, asyncHandler, validation
  scripts/seed.js    # scripted end-to-end demo
  app.js             # builds the Express app (importable in tests)
  server.js          # starts the HTTP server
tests/api.test.js    # integration tests (node --test)
requests.http        # REST Client request collection
```
