/**
 * End-to-end check against a RUNNING server (npm run dev or npm start):
 *   npm run verify                      (defaults to http://localhost:3000)
 *   npm run verify -- http://host:port
 * It books fictional details and cancels them again, so no appointment stays used.
 */
import { randomUUID } from "node:crypto";

const base = process.argv[2] ?? "http://localhost:3000";
let failures = 0;

function check(label: string, passed: boolean, detail: string): void {
  if (!passed) failures += 1;
  console.log(`${passed ? "PASS" : "FAIL"}  ${label}  [${detail}]`);
}

type Slot = { id: string; startsAt: string; available: boolean };

async function openSlots(): Promise<Slot[]> {
  const response = await fetch(`${base}/api/availability`);
  const body = (await response.json()) as { slots: Slot[] };
  return body.slots.filter((slot) => slot.available);
}

async function book(slotId: string, who: string, key: string) {
  const response = await fetch(`${base}/api/bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify({
      serviceId: "phone-diagnosis",
      slotId,
      name: `${who} Verify`,
      email: `${who}@example.com`,
    }),
  });
  const body = (await response.json()) as {
    token?: string;
    error?: string;
    booking?: { reference: string };
  };
  return { status: response.status, ...body };
}

const cancel = (token: string) =>
  fetch(`${base}/api/booking/cancel`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });

const [first, second] = await openSlots();
if (!first || !second) {
  throw new Error("Need two open appointments. Run `npm run db:reset` and try again.");
}
console.log(`Verifying ${base} at ${new Date().toISOString()}\n`);

console.log("1. Two customers request the same appointment at the same time");
const pair = await Promise.all([
  book(first.id, "asha", randomUUID()),
  book(first.id, "ravi", randomUUID()),
]);
const statuses = pair.map((r) => r.status).sort();
check("exactly one succeeds, one conflicts", `${statuses}` === "201,409", `HTTP ${statuses}`);
const winner = pair.find((r) => r.status === 201);
const loser = pair.find((r) => r.status === 409);
check("the loser is told why", loser?.error === "slot_taken", `error=${loser?.error}`);
check(
  "the appointment is no longer offered",
  !(await openSlots()).some((s) => s.id === first.id),
  "availability re-read",
);

console.log("\n2. A retried submission (same Idempotency-Key, same details)");
const key = randomUUID();
const original = await book(second.id, "meera", key);
const retry = await book(second.id, "meera", key);
check("first attempt creates", original.status === 201, `HTTP ${original.status}`);
check("retry replays instead of creating", retry.status === 200, `HTTP ${retry.status}`);
check(
  "retry returns the same booking and private link",
  retry.token === original.token && retry.booking?.reference === original.booking?.reference,
  `reference ${original.booking?.reference} == ${retry.booking?.reference}`,
);
const reused = await book(first.id, "meera", key);
check("same key with different details is rejected", reused.status === 422, `HTTP ${reused.status}`);

console.log("\n3. A double-click: two identical requests at once");
await cancel(original.token!);
const doubleKey = randomUUID();
const clicks = await Promise.all([
  book(second.id, "meera", doubleKey),
  book(second.id, "meera", doubleKey),
]);
const clickStatuses = clicks.map((r) => r.status).sort();
check("one create, one replay", `${clickStatuses}` === "200,201", `HTTP ${clickStatuses}`);
check("both get the same link", clicks[0].token === clicks[1].token, "tokens compared");

console.log("\n4. Cancelling releases the appointment; guessing does not grant access");
for (const result of [winner, clicks[0]]) if (result?.token) await cancel(result.token);
const reopened = await openSlots();
check(
  "both appointments are open again",
  [first.id, second.id].every((id) => reopened.some((s) => s.id === id)),
  "availability re-read",
);
const guess = await fetch(`${base}/api/booking`, { headers: { Authorization: "Bearer 1" } });
check("a booking number is not a credential", guess.status === 404, `HTTP ${guess.status}`);

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
// Not process.exit(): on Windows that can abort while fetch sockets are still closing.
process.exitCode = failures === 0 ? 0 : 1;
