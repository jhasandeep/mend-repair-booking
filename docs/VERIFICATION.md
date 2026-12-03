# Verification note

Run on 1 December 2026 (UTC), Windows 11, Node 24.11.1. Reproduce with `npm test`, `npm run typecheck`, and `npm run verify` against a running server.

## Two simultaneous requests for one slot

### Automated, in the repository (`tests/concurrency.test.ts`)

Each contender is a **separate worker thread with its own SQLite connection**. All wait on a shared barrier and are released together. (Two promises in one process would run one after the other and prove nothing.)

| Test | Result required |
| --- | --- |
| Two customers, same slot, repeated 6 times | one `created`, one `slot_taken`, one confirmed row |
| Eight customers, same slot | 1 success, 7 conflicts |
| Same request sent twice at once | one `created`, one `replayed`, same token |
| Second insert with application checks bypassed | database rejects it (`UNIQUE constraint`) |

**Do these tests detect a broken implementation?** Protections were removed temporarily in a copy of the project:

| Removed | Concurrency tests failing |
| --- | --- |
| Unique index only | 1 of 4 (the bypass test; the write lock still holds) |
| Unique index and `BEGIN IMMEDIATE` | 4 of 4 |
| Write lock and application check, index kept | 3 of 4 (the index still blocks the duplicate, but losers no longer get a clean `slot_taken`) |

### Automated, over real HTTP (`npm run verify`)

Output from a run against `npm run dev`:

```
1. Two customers request the same appointment at the same time
PASS  exactly one succeeds, one conflicts  [HTTP 201,409]
PASS  the loser is told why  [error=slot_taken]
PASS  the appointment is no longer offered  [availability re-read]

2. A retried submission (same Idempotency-Key, same details)
PASS  first attempt creates  [HTTP 201]
PASS  retry replays instead of creating  [HTTP 200]
PASS  retry returns the same booking and private link  [reference MR-UG2TN3 == MR-UG2TN3]
PASS  same key with different details is rejected  [HTTP 422]

3. A double-click: two identical requests at once
PASS  one create, one replay  [HTTP 200,201]
PASS  both get the same link  [tokens compared]

4. Cancelling releases the appointment; guessing does not grant access
PASS  both appointments are open again  [availability re-read]
PASS  a booking number is not a credential  [HTTP 404]

All checks passed.
```

A single server process handles these requests in turn, so this run checks the HTTP behaviour. The worker-thread tests above are the evidence for true parallel writers.

## A retried submission

- **Automated:** same key returns the same booking and link; a reused key with different details is rejected; a failed attempt does not use up its key (`tests/lifecycle.test.ts`, `tests/api.test.ts`).
- **Scripted browser run (lost reply):** the request was forwarded to the server, which answered 201, and the answer was then discarded before the page saw it. The page showed "We didn't hear back". A double-click on "Try again" produced one request, answered 200, and opened the booking.
- **Scripted browser run (reload):** same lost reply, then a page reload. The "last request didn't get a reply" banner appeared, and "Check and finish booking" opened the booking.

## All automated tests: 20 passed

```
tests/api.test.ts (4)
  creates (201), replays (200), reads, cancels, and shows the slot again
  answers a conflict with fresh availability and nobody else's details
  rejects bad input with field errors, and missing or wrong tokens with 404
  hides internals on a server error and logs no customer details
tests/lifecycle.test.ts (12)
  creates six future, non-overlapping appointments across the next three days, once
  returns the original booking and link for a repeated request
  rejects a reused key carrying different details
  does not use up a key on a failed attempt
  releases the slot on cancel so another customer can take it
  treats a second cancel as a no-op that cannot affect the next customer
  refuses past appointments and late cancellations
  keeps bookings and cancellations after the database is reopened
  drops customer-supplied price, duration and status
  reports each invalid field
  accepts a one-letter name but not a blank one
  does not store the private token, and no id or reference opens a booking
tests/concurrency.test.ts (4)
  (listed above)
```

## Other checks the assistant ran

These were driven by temporary Playwright scripts in Microsoft Edge (Chromium). The scripts are **not** part of the repository, so treat them as one-off checks rather than repeatable tests.

- Phone happy path, validation (focus moves to the first bad field), conflict (name kept), confirmation, reload, calendar download, cancel, cancelled state.
- Bad private link, failed loading and retry, sold-out state.
- No horizontal scrolling at 320 px and 375 px.
- A booking completed using the keyboard only.
- Skip link leaves the private token in the URL; Escape closes the cancel prompt and returns focus.
- Server restarted mid-recording; the booking was still there after reload.
- No browser console errors apart from the deliberately failed requests.
- Screenshots reviewed by eye at phone and desktop widths.
- Dev server log searched for emails, tokens and booking links: none found.
- Contrast calculated for the main colour pairs: small text 4.5:1 or higher (most above 5:1), large gradient headline 4.4:1 or higher, control borders 3.2:1 or higher.
- Clean copy: `npm ci`, `npm run setup`, tests, type check and build all succeeded.

## Fixes after a UI review

A review found that with a blank name and a bad email, one click on Confirm showed only the email error. Cause: the error that appeared when the email field lost focus pushed the button down between press and release, so the click never happened. Space for field errors is now reserved.

Reproduced before the fix, then checked afterwards with a scripted Edge run against a production build and a temporary database (one-off script, not in the repository):

- Both errors appear on one click, focus moves to the name field, and the button moves 0 px.
- A one-letter name books; the heading reads "Your booking is confirmed" after a reload.
- The cancelled page shows "To pay: Nothing".
- Keyboard focus rings appear on the service cards and time slots.
- The downloaded calendar file contains UTC start time and the private link.
- No horizontal scrolling at 320 px and 375 px; a conflict keeps name and email.

## Not yet checked by a person

No manual testing by a human has been done. Worth doing before submission:

- [ ] Book, reload and cancel on a real phone (`npm run build`, `npm start`, open the network address).
- [ ] Screen reader pass (NVDA, VoiceOver or TalkBack), especially errors and the conflict notice.
- [ ] Safari and Firefox.
- [ ] Reduced-motion setting turned on (handled in CSS, not observed).
- [ ] Open the downloaded calendar file in a calendar app.
- [ ] Re-record the demo: the current one predates the wording and layout fixes above.
- [ ] Watch the demo recording. It was produced by an automated script with on-screen captions; replace it with your own if a hand-recorded one is expected.
