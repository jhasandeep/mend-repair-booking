# Mend: repair booking

A small booking journey for a fictional phone and laptop repair shop. Next.js 16 (App Router), React 19, TypeScript, SQLite through Node's built-in `node:sqlite`, and hand-written CSS. No external services.

- Demo recording (phone width): [docs/demo-phone.webm](docs/demo-phone.webm)
- Verification note: [docs/VERIFICATION.md](docs/VERIFICATION.md)

## Run it

Requires **Node 24 or newer**. No database to install.

```bash
npm ci
npm run setup      # creates .env.local with a random secret, seeds 6 appointments
npm run dev        # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run build` then `npm start` | Production build. Use this to try it from a phone on the same network. |
| `npm run seed` | Seeds only if there are no appointments yet. |
| `npm run db:reset` | **Deletes all bookings** and creates six fresh appointments. Needed once the seeded days have passed. |
| `npm test` | Automated tests (their own temporary databases). |
| `npm run typecheck` | Type check. |
| `npm run verify` | Race, retry and cancellation checks against a running server. Another address: `npm run verify -- http://localhost:3123` |

Node may print `ExperimentalWarning: SQLite is an experimental feature`. It is expected.

## Three key product and design decisions

**1. Time first, identity last.** Services, price, length and open times are on the first screen with nothing to fill in. Name and email appear only after a service and time are chosen. A click or tap on a choice scrolls to the next unfinished step; arrow-key browsing does not move the page. Taken times stay visible, struck through, so the list never silently shrinks. On a phone, a bottom bar keeps the selection in view, says "not booked yet", and jumps to the next step; on a desktop the summary card offers the same jump when the form is out of view.

**2. The state is never ambiguous.** A summary card follows the choices. After booking, a large success mark, a **Confirmed** badge and plain wording say there is nothing else to confirm; cancelling changes all three. The page lists what to do next and is honest that no email is sent, so the private link must be saved (copy, or a calendar entry that contains it).

**3. Failure keeps your work and offers the next move.**

| Situation | What the customer gets |
| --- | --- |
| Someone else took the time | "You haven't been booked", name and email kept, the two nearest open times as one-tap buttons |
| No reply to the booking request | "We can't confirm yet", and a retry that cannot create a second booking |
| Page reloaded before a reply arrived | A banner offering to check that same request |
| Times fail to load | "Nothing was booked", with a retry |
| Everything is booked | An empty state; no details are requested |
| Cancel fails | The booking stays on screen; retrying is safe |

**The one small interaction:** the one-tap **"Use Wed 2 Dec, 3:30 pm"** button after a conflict. It replaces scrolling back, rescanning the calendar and wondering whether anything typed was lost.

## Effort in the original process

| Source of effort | Response |
| --- | --- |
| Customer types contact details before learning whether any time suits | **Implemented:** availability comes first, and details survive a conflict |
| Vague confirmation leads to "am I booked?" calls to staff | **Implemented:** explicit status page behind a private link |
| Staff remind customers by hand, or absorb no-shows | **Proposed, not built** (see below) |

**Proposed automation: reminders.** A scheduled job runs every 15 minutes, selects confirmed bookings starting in about 24 hours with no `reminder_sent_at`, sends one email containing the private link (rebuildable from the stored nonce) with a cancel option, then records the send. Cancellations release the slot without staff involvement. It needs email delivery, which is out of scope. Today the downloadable calendar entry only includes a 2-hour reminder.

### Measuring it

Counts observed in the implemented flow (scripted browser runs, not user research):

| Measure | Observed |
| --- | --- |
| Personal fields filled before seeing open times | 0 |
| Actions to book | 5: service, time, name, email, confirm |
| Fields re-typed after a slot conflict | 0 |
| Actions to recover from a conflict | 2: "Use this time", confirm |

The original form was not available, so there is no measured "before". With real traffic I would track completion from first view to confirmation, the share of conflicts that still end in a booking, "am I booked?" contacts per 100 bookings, and the no-show rate. **Hypotheses, not measurements:** fewer abandoned forms, fewer confirmation calls, and fewer no-shows once reminders exist.

## Architecture

```
Browser                              Next.js server                      SQLite (data/repair.db)
/            booking-flow.tsx  ──►  GET  /api/availability    ──┐
                               ──►  POST /api/bookings          ├─►  server/bookings.ts ─► services
/booking#…   booking-view.tsx  ──►  GET  /api/booking           │    (all business rules)   slots
                               ──►  POST /api/booking/cancel  ──┘                           bookings
```

- `src/server/` holds the rules and persistence and does not depend on Next.js, so tests call it directly.
- `src/app/api/` are thin route handlers: parse, call, map errors.
- `src/components/` and `src/lib/` are the interface. `lib/types.ts` and `lib/validate.ts` are shared by both sides.

### Data model

- `services`: id, name, price in paise, duration.
- `slots`: id, `starts_at`, `ends_at` as UTC epoch milliseconds. Shown in Asia/Kolkata.
- `bookings`: reference, slot, service, **price and duration copied at booking time**, name, email, status (`confirmed` or `cancelled`), timestamps, hashed idempotency key, request hash, token nonce, token hash.

### API

| Endpoint | Input | Success | Failures |
| --- | --- | --- | --- |
| `GET /api/availability` | none | services, future slots with `available` | 500 |
| `POST /api/bookings` | `Idempotency-Key` header; `serviceId`, `slotId`, `name`, `email` | 201 new, 200 replay: token and booking | 400 field errors, 409 `slot_taken` or `slot_unavailable` (with fresh availability), 422 key reused, 500 |
| `GET /api/booking` | `Authorization: Bearer <token>` | booking | 404, 500 |
| `POST /api/booking/cancel` | same header | booking, now cancelled | 404, 409 too late, 500 |

Only the four listed booking fields are read. Price, duration and availability always come from the database. Error responses carry codes, not internals; logs record an error's name and code only.

### Concurrency control

1. A **partial unique index**, `bookings(slot_id) WHERE status = 'confirmed'`, makes a second confirmed booking impossible, whatever the code does.
2. Create and cancel run inside `BEGIN IMMEDIATE`, which takes the write lock before reading, so the check and the insert cannot interleave, even across processes. The loser then gets a clear `slot_taken`.

Cancelling changes the status, which drops the row from the index and releases the slot.

### Retry semantics

- The browser creates a random key for one set of details and sends it as `Idempotency-Key`.
- **Same key, same details:** the original booking and link are returned (200). Nothing new is created.
- **Same key, different details:** rejected (422).
- **Failed attempts** (conflict, validation, server error) store nothing, so they do not use up the key.
- The browser keeps the key until it gets a definite answer, including across a reload of the same tab. Changing any detail creates a new key.
- A replay after cancellation shows the cancelled booking; it does not revive it.
- The submit button also ignores double clicks, but the guarantee is the server's.

### Private-link access

The link is `/booking#<token>`. The token is `HMAC-SHA256(APP_SECRET, random 32-byte nonce)`. The database stores the nonce and a SHA-256 of the token, not the token. Because it sits after `#`, the browser does not send it in page requests or referrers; the app sends it to the API in a header. Booking numbers and the human-readable reference (`MR-…`) open nothing.

**Limitation:** possessing the link is the whole authorisation. Anyone who has it (a forwarded message, browser history, a shared or synced calendar) can see the name and email and cancel. Links do not expire, cannot be revoked, and cannot be recovered if lost.

## Assumptions

- "Mend" and its wording are invented. No payment is taken; the diagnostic fee is paid at the shop, and any repair is quoted separately.
- "Future" means the start time is later than the server's clock. Cancellation is allowed until the appointment starts.
- Seeding makes two appointments on each of the next three days (not today), once.
- One person may hold several bookings. Email format is checked, ownership is not.
- Cancelled bookings are kept as history.
- Times are shown only in India time, labelled as such.
- Only a name and email are collected, as the brief specifies. There is no device model, fault description or phone number, and the fictional shop has no address.
- Any non-blank name up to 80 characters is accepted, including one letter.
- The six seeded appointments are the whole calendar. The page says so rather than implying there are more dates.

## Limitations

- No rate limiting: someone could occupy all six slots with made-up details.
- If a reply is lost and the customer **changes details** (or picks "Start over", or closes the tab) before retrying, the next submission is a new booking. The first may also exist, and its link is then unreachable.
- Customer details are stored unencrypted with no retention policy. No Content Security Policy; local HTTP only.
- Over plain HTTP on a network address, one-tap copy is blocked by the browser; the link is selected for manual copying.
- SQLite suits one server machine, not a fleet.
- Not tested on physical phones, with a screen reader, or in Safari or Firefox.

## Proposed improvements (not implemented)

1. Reminder emails (above), which would also allow recovering a lost link.
2. After a lost reply, resolve the earlier attempt before letting the details change.
3. Rate limiting and a short-lived hold on a chosen slot.
4. Browser tests in the repository and an accessibility pass with real screen readers.
5. A rolling slot schedule so the demo does not need a reset.

## Assistance used

This project was built with **Claude Code**, Anthropic's AI coding assistant, working from the assignment brief. The assistant wrote the code, styles, tests and these documents, proposed the product and design decisions above, ran the scripted browser checks and produced the demo recording with an automated script. The author's instruction was to understand the brief and build it in Next.js.

> **Author to complete before submitting:** what you reviewed, changed, or decided yourself.

Libraries: Next.js, React, TypeScript, Vitest, Playwright (only used for the checks and recording), and the Inter font via Fontsource. Icons and the hero illustration are hand-written SVG.
