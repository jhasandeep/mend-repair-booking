import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cancelBooking, createBooking, getAvailability, getBooking } from "../src/server/bookings.ts";
import { openDatabase } from "../src/server/db.ts";
import { seedDatabase } from "../src/server/seed.ts";
import { parseBookingRequest } from "../src/server/validation.ts";
import { SECRET, firstSlotId, newKey, requestFor, tempDatabase } from "./helpers.ts";

let temp: ReturnType<typeof tempDatabase>;
beforeEach(() => (temp = tempDatabase()));
afterEach(() => temp.cleanup());

const book = (slotId: string, key = newKey(), who = "asha", now?: number) =>
  createBooking(temp.db, {
    secret: SECRET,
    idempotencyKey: key,
    request: requestFor(slotId, who),
    now,
  });

const isAvailable = (slotId: string) =>
  getAvailability(temp.db).slots.find((s) => s.id === slotId)?.available;

describe("seed data", () => {
  it("creates six future, non-overlapping appointments across the next three days, once", () => {
    const { slots, services } = getAvailability(temp.db);
    expect(slots).toHaveLength(6);
    slots.slice(1).forEach((slot, i) => {
      expect(Date.parse(slot.startsAt)).toBeGreaterThanOrEqual(Date.parse(slots[i].endsAt));
    });
    const days = new Set(
      slots.map((s) => new Date(s.startsAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })),
    );
    expect(days.size).toBe(3);
    expect(services.map((s) => [s.name, s.pricePaise, s.durationMinutes])).toEqual([
      ["Phone diagnosis", 29_900, 30],
      ["Laptop diagnosis", 49_900, 30],
    ]);
    expect(seedDatabase(temp.db)).toBe(0);
  });
});

describe("retries", () => {
  it("returns the original booking and link for a repeated request", () => {
    const slotId = firstSlotId(temp.db);
    const key = newKey();
    const first = book(slotId, key);
    const retry = book(slotId, key);

    expect(first.replayed).toBe(false);
    expect(retry.replayed).toBe(true);
    expect(retry.token).toBe(first.token);
    expect(retry.booking.reference).toBe(first.booking.reference);
  });

  it("rejects a reused key carrying different details", () => {
    const [a, b] = getAvailability(temp.db).slots;
    const key = newKey();
    book(a.id, key);
    expect(() => book(b.id, key)).toThrow("idempotency_key_reused");
    expect(isAvailable(b.id)).toBe(true);
  });

  it("does not use up a key on a failed attempt", () => {
    const slotId = firstSlotId(temp.db);
    const holder = book(slotId, newKey(), "ravi");
    const key = newKey();
    expect(() => book(slotId, key)).toThrow("slot_taken");
    cancelBooking(temp.db, holder.token);
    expect(book(slotId, key).replayed).toBe(false);
  });
});

describe("conflict, cancellation and recovery", () => {
  it("releases the slot on cancel so another customer can take it", () => {
    const slotId = firstSlotId(temp.db);
    const mine = book(slotId);
    expect(isAvailable(slotId)).toBe(false);
    expect(() => book(slotId, newKey(), "ravi")).toThrow("slot_taken");

    const cancelled = cancelBooking(temp.db, mine.token);
    expect(cancelled.status).toBe("cancelled");
    expect(cancelled.canCancel).toBe(false);
    expect(isAvailable(slotId)).toBe(true);
    expect(book(slotId, newKey(), "ravi").booking.status).toBe("confirmed");
    // The first customer's link still shows their own cancelled booking.
    expect(getBooking(temp.db, mine.token).status).toBe("cancelled");
  });

  it("treats a second cancel as a no-op that cannot affect the next customer", () => {
    const slotId = firstSlotId(temp.db);
    const mine = book(slotId);
    const once = cancelBooking(temp.db, mine.token);
    const theirs = book(slotId, newKey(), "ravi");
    const twice = cancelBooking(temp.db, mine.token);

    expect(twice.cancelledAt).toBe(once.cancelledAt);
    expect(getBooking(temp.db, theirs.token).status).toBe("confirmed");
  });

  it("refuses past appointments and late cancellations", () => {
    const [slot] = getAvailability(temp.db).slots;
    const afterStart = Date.parse(slot.startsAt) + 1;

    expect(() => book(slot.id, newKey(), "asha", afterStart)).toThrow("slot_unavailable");
    expect(() => book("no-such-slot")).toThrow("slot_unavailable");
    const mine = book(slot.id);
    expect(() => cancelBooking(temp.db, mine.token, afterStart)).toThrow("too_late_to_cancel");
    expect(getAvailability(temp.db, afterStart).slots.map((s) => s.id)).not.toContain(slot.id);
  });

  it("keeps bookings and cancellations after the database is reopened", () => {
    const [a, b] = getAvailability(temp.db).slots;
    const kept = book(a.id);
    const dropped = book(b.id, newKey(), "ravi");
    cancelBooking(temp.db, dropped.token);
    temp.db.close();

    const reopened = openDatabase(temp.path);
    seedDatabase(reopened);
    expect(getBooking(reopened, kept.token).status).toBe("confirmed");
    expect(getBooking(reopened, dropped.token).status).toBe("cancelled");
    reopened.close();
  });
});

describe("server authority and privacy", () => {
  it("drops customer-supplied price, duration and status", () => {
    const slotId = firstSlotId(temp.db);
    const request = parseBookingRequest({
      ...requestFor(slotId),
      pricePaise: 1,
      durationMinutes: 600,
      status: "cancelled",
    });
    const { booking } = createBooking(temp.db, { secret: SECRET, idempotencyKey: newKey(), request });
    expect(booking).toMatchObject({ pricePaise: 29_900, durationMinutes: 30, status: "confirmed" });
  });

  it("reports each invalid field", () => {
    expect(() => parseBookingRequest({ name: " ", email: "not-an-email" })).toThrow(
      expect.objectContaining({
        fields: expect.objectContaining({
          serviceId: expect.any(String),
          slotId: expect.any(String),
          name: expect.any(String),
          email: expect.any(String),
        }),
      }),
    );
  });

  it("accepts a one-letter name but not a blank one", () => {
    const slotId = firstSlotId(temp.db);
    expect(parseBookingRequest({ ...requestFor(slotId), name: "O" }).name).toBe("O");
    expect(() => parseBookingRequest({ ...requestFor(slotId), name: "   " })).toThrow(
      expect.objectContaining({ fields: { name: expect.any(String) } }),
    );
  });

  it("does not store the private token, and no id or reference opens a booking", () => {
    const mine = book(firstSlotId(temp.db));
    const row = temp.db.prepare("SELECT * FROM bookings").get() as Record<string, unknown>;

    expect(Object.values(row)).not.toContain(mine.token);
    for (const guess of ["1", String(row.id), mine.booking.reference, String(row.token_hash)]) {
      expect(() => getBooking(temp.db, guess)).toThrow("not_found");
      expect(() => cancelBooking(temp.db, guess)).toThrow("not_found");
    }
  });
});
