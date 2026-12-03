import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { transaction } from "./db.ts";

const SERVICES = [
  { id: "phone-diagnosis", name: "Phone diagnosis", pricePaise: 29_900 },
  { id: "laptop-diagnosis", name: "Laptop diagnosis", pricePaise: 49_900 },
];

/** Shop-local start times for tomorrow, the day after, and the day after that. */
const SLOT_TIMES = [
  ["10:00", "15:30"],
  ["11:00", "16:00"],
  ["10:30", "14:00"],
];

const DAY_MS = 86_400_000;
const SLOT_MS = 30 * 60_000;

/** Calendar date in the shop's timezone, as YYYY-MM-DD. */
function shopDate(instant: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(instant);
}

/**
 * Seeds services, then six slots on first setup only. Running it again changes
 * nothing, unless `reset` is set, which deletes every booking and slot.
 * Returns the number of slots created.
 */
export function seedDatabase(db: DatabaseSync, { now = Date.now(), reset = false } = {}): number {
  return transaction(db, () => {
    if (reset) db.exec("DELETE FROM bookings; DELETE FROM slots;");

    const upsertService = db.prepare(`
      INSERT INTO services (id, name, price_paise, duration_minutes, position)
      VALUES (?, ?, ?, 30, ?)
      ON CONFLICT (id) DO UPDATE SET name = excluded.name, price_paise = excluded.price_paise
    `);
    SERVICES.forEach((s, i) => upsertService.run(s.id, s.name, s.pricePaise, i));

    const existing = db.prepare("SELECT COUNT(*) AS n FROM slots").get() as { n: number };
    if (existing.n > 0) return 0;

    const insertSlot = db.prepare("INSERT INTO slots (id, starts_at, ends_at) VALUES (?, ?, ?)");
    let created = 0;
    SLOT_TIMES.forEach((times, index) => {
      const date = shopDate(now + (index + 1) * DAY_MS);
      for (const time of times) {
        // India has no daylight saving, so a fixed +05:30 offset is exact.
        const start = Date.parse(`${date}T${time}:00+05:30`);
        insertSlot.run(randomUUID(), start, start + SLOT_MS);
        created += 1;
      }
    });
    return created;
  });
}
