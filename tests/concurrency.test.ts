import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { firstSlotId, newKey, race, requestFor, tempDatabase } from "./helpers.ts";

let temp: ReturnType<typeof tempDatabase>;
beforeEach(() => (temp = tempDatabase()));
afterEach(() => temp.cleanup());

const confirmedCount = (slotId: string) =>
  (
    temp.db
      .prepare("SELECT COUNT(*) AS n FROM bookings WHERE slot_id = ? AND status = 'confirmed'")
      .get(slotId) as { n: number }
  ).n;

describe("the booking invariant: one confirmed booking per slot", () => {
  it("gives two simultaneous customers exactly one success", async () => {
    // Repeated, because a race that passes once can simply have been lucky.
    for (let round = 0; round < 6; round += 1) {
      temp.cleanup();
      temp = tempDatabase();
      const slotId = firstSlotId(temp.db);

      const results = await race(temp.path, [
        { idempotencyKey: newKey(), request: requestFor(slotId, "asha") },
        { idempotencyKey: newKey(), request: requestFor(slotId, "ravi") },
      ]);

      expect(results.map((r) => r.outcome).sort()).toEqual(["created", "slot_taken"]);
      expect(confirmedCount(slotId)).toBe(1);
    }
  });

  it("holds with eight contenders", async () => {
    const slotId = firstSlotId(temp.db);
    const results = await race(
      temp.path,
      Array.from({ length: 8 }, (_, i) => ({
        idempotencyKey: newKey(),
        request: requestFor(slotId, `person${i}`),
      })),
    );

    expect(results.filter((r) => r.outcome === "created")).toHaveLength(1);
    expect(results.filter((r) => r.outcome === "slot_taken")).toHaveLength(7);
    expect(confirmedCount(slotId)).toBe(1);
  });

  it("turns a simultaneous double submit into one booking and one link", async () => {
    const slotId = firstSlotId(temp.db);
    const attempt = { idempotencyKey: newKey(), request: requestFor(slotId) };
    const results = await race(temp.path, [attempt, attempt]);

    expect(results.map((r) => r.outcome).sort()).toEqual(["created", "replayed"]);
    expect(results[0].token).toBe(results[1].token);
    expect(confirmedCount(slotId)).toBe(1);
  });

  it("is enforced by the database even if application checks are bypassed", () => {
    const slotId = firstSlotId(temp.db);
    const insert = temp.db.prepare(
      `INSERT INTO bookings (reference, slot_id, service_id, price_paise, duration_minutes,
         customer_name, customer_email, status, created_at, idempotency_key_hash,
         request_hash, token_nonce, token_hash)
       VALUES (?, ?, 'phone-diagnosis', 29900, 30, 'X', 'x@example.com', 'confirmed', 0, ?, '', '', ?)`,
    );
    insert.run("MR-1", slotId, "k1", "t1");
    expect(() => insert.run("MR-2", slotId, "k2", "t2")).toThrow(/UNIQUE constraint/);
  });
});
