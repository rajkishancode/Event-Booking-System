# 🎬 Demo Video Script — Event Booking System

**Target length:** 3–4 minutes · **Show your face** · **Speak in English**

**Before you hit record:**
- Open two terminals in `D:\cactro\Event-Booking-System`.
- Have the README and this script open.
- Have your webcam on (face visible).
- Terminal 2 ready to paste the PowerShell commands from `README` section 4 / `requests.http`.

> Tip: The lines in **SAY** are what you speak. The lines in **DO** are what you click/run. Keep them in sync.

---

## [0:00 – 0:25] Intro (face on camera)

**SAY:**
> "Hi, my name is _[your name]_. In this video I'll walk you through the Event Booking System backend I built. It's a REST API with two types of users — Event Organizers, who create and manage events, and Customers, who browse events and book tickets. It has role-based access control, and two background jobs for sending notifications. Let me show you how it works."

**DO:** Just talk to the camera. Optionally show the project folder open in VS Code.

---

## [0:25 – 0:55] Tech overview (screen: README)

**SAY:**
> "It's built with Node.js and Express. I kept it zero-setup — it uses an in-memory data store and a custom asynchronous job queue, so it runs with a single command, no database or Redis needed. Here in the README I've documented the full API and all my design decisions."

**DO:**
- Scroll the README to the **API reference** table, then the **Design decisions** section.
- Point at the roles/permissions table.

---

## [0:55 – 1:20] Prove it works — run the tests

**SAY:**
> "First, let me run the automated test suite to show everything works correctly."

**DO (Terminal 1):**
```powershell
npm test
```

**SAY (while it runs):**
> "There are twelve tests passing — they cover authentication, role-based access, the booking flow, and importantly a concurrency test that fires ten simultaneous bookings at an event with only five tickets, and confirms exactly five succeed. So there's no overbooking."

---

## [1:20 – 1:40] Start the server

**SAY:**
> "Now let me start the server so we can make real requests."

**DO (Terminal 1):**
```powershell
npm start
```

**SAY:**
> "It's running on localhost port 4000. I'll keep this terminal visible, because all the request logs and the background-job logs show up right here."

---

## [1:40 – 2:20] The flow — register & create an event

**SAY:**
> "I'll use a second terminal to act as the users. First I register an organizer and a customer — each gets a login token. Notice they have different roles."

**DO (Terminal 2):**
```powershell
$base = "http://localhost:4000"
$org = Invoke-RestMethod -Uri "$base/api/auth/register" -Method Post -ContentType "application/json" -Body '{"name":"Olivia","email":"olivia@events.com","password":"pass123","role":"organizer"}'
$orgTok = $org.token
$cust = Invoke-RestMethod -Uri "$base/api/auth/register" -Method Post -ContentType "application/json" -Body '{"name":"Alice","email":"alice@mail.com","password":"pass123","role":"customer"}'
$custTok = $cust.token
```

**SAY:**
> "Now the organizer creates an event — a tech conference with a hundred tickets."

**DO (Terminal 2):**
```powershell
$event = Invoke-RestMethod -Uri "$base/api/events" -Method Post -ContentType "application/json" -Headers @{Authorization="Bearer $orgTok"} -Body '{"title":"Tech Conference 2026","venue":"Bangalore","startsAt":"2026-12-01T10:00:00.000Z","totalTickets":100,"price":25}'
$eventId = $event.event.id
$event.event
```

---

## [2:20 – 2:50] Booking → Background Job 1 (the key moment)

**SAY:**
> "Now the customer books two tickets. Watch what happens — the API responds instantly saying the confirmation email is *queued*..."

**DO (Terminal 2):**
```powershell
Invoke-RestMethod -Uri "$base/api/events/$eventId/bookings" -Method Post -ContentType "application/json" -Headers @{Authorization="Bearer $custTok"} -Body '{"quantity":2}'
```

**SAY (switch to Terminal 1):**
> "...and here in the server console, a moment later, the first background job fires — it simulates sending the booking confirmation email to Alice. This runs asynchronously, after the response was already sent. That's Background Task 1."

**DO:** Point at the `📧 [JOB: booking.confirmation]` log in Terminal 1.

---

## [2:50 – 3:20] Update event → Background Job 2

**SAY:**
> "Now the organizer updates the event — let's change the venue and price. This should notify everyone who booked."

**DO (Terminal 2):**
```powershell
Invoke-RestMethod -Uri "$base/api/events/$eventId" -Method Put -ContentType "application/json" -Headers @{Authorization="Bearer $orgTok"} -Body '{"venue":"Hyderabad","price":30}'
```

**SAY (switch to Terminal 1):**
> "And again in the console, the second background job fires — it finds every customer who booked this event and notifies them. Right now that's Alice. That's Background Task 2."

**DO:** Point at the `🔔 [JOB: event.update.notification]` log in Terminal 1.

---

## [3:20 – 3:45] Role-based access control

**SAY:**
> "Finally, let me show the access control. If a customer tries to create an event — something only organizers can do — the system rejects it with a 403 Forbidden."

**DO (Terminal 2):**
```powershell
Invoke-RestMethod -Uri "$base/api/events" -Method Post -ContentType "application/json" -Headers @{Authorization="Bearer $custTok"} -Body '{"title":"Nope","startsAt":"2026-12-01T10:00:00.000Z","totalTickets":5,"price":1}'
```

**SAY:**
> "There's the 403 — the role system blocks it. The reverse is also enforced: organizers can't book tickets."

---

## [3:45 – 4:00] Wrap up (face on camera)

**SAY:**
> "So that's the Event Booking System — role-based access for organizers and customers, safe ticket booking with no overbooking, and two asynchronous background jobs for confirmations and update notifications. Everything, including my design decisions, is documented in the README. Thanks for watching!"

**DO:** Back to camera. Smile, done. ✅

---

### Backup option (if commands feel risky on camera)
Instead of the manual commands, you can run the one-shot scripted demo:
```powershell
npm run seed
```
It registers users, creates an event, books tickets, and updates the event automatically — so both background jobs fire on screen. Narrate it using the same SAY lines for the booking and update steps.
