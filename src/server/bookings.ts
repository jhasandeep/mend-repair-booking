import type { DatabaseSync } from "node:sqlite";
import type { Availability, Booking, BookingRequest } from "../lib/types.ts";
import { transaction } from "./db.ts";
import { BookingError } from "./errors.ts";
import { deriveToken, newNonce, newReference, sha256 } from "./tokens.ts";

type BookingRow = {
  reference: string;
  status: Booking["status"];
  service_name: string;
  price_paise: number;
  duration_minutes: number;
  starts_at: number;
  ends_at: number;
  customer_name: string;
  customer_email: string;
  cancelled_at: number | null;
};

const SELECT_BOOKING = `
  SELECT b.reference, b.status, s.name AS service_name, b.price_paise, b.duration_minutes,
         t.starts_at, t.ends_at, b.customer_name, b.customer_email, b.cancelled_at
  FROM bookings b
  JOIN services s ON s.id = b.service_id
  JOIN slots t ON t.id = b.slot_id
`;

const iso = (ms: number) => new Date(ms).toISOString();

function toBooking(row: BookingRow, now: number): Booking {
  return {
    reference: row.reference,
    status: row.status,
    serviceName: row.service_name,
    pricePaise: row.price_paise,
    durationMinutes: row.duration_minutes,
    startsAt: iso(row.starts_at),
    endsAt: iso(row.ends_at),
    name: row.customer_name,
    email: row.customer_email,
    cancelledAt: row.cancelled_at === null ? null : iso(row.cancelled_at),
    canCancel: row.status === "confirmed" && row.starts_at > now,
  };
}

/** Public data only: no customer details, no booking identifiers. */
export function getAvailability(db: DatabaseSync, now = Date.now()): Availability {
  const services = db
    .prepare("SELECT id, name, price_paise, duration_minutes FROM services ORDER BY position")
    .all() as { id: string; name: string; price_paise: number; duration_minutes: number }[];

  const slots = db
    .prepare(
      `SELECT t.id, t.starts_at, t.ends_at,
              NOT EXISTS (SELECT 1 FROM bookings b
                          WHERE b.slot_id = t.id AND b.status = 'confirmed') AS available
       FROM slots t WHERE t.starts_at > ? ORDER BY t.starts_at`,
    )
    .all(now) as { id: string; starts_at: number; ends_at: number; available: number }[];

  return {
    serverNow: iso(now),
    services: services.map((s) => ({
      id: s.id,
      name: s.name,
      pricePaise: s.price_paise,
      durationMinutes: s.duration_minutes,
    })),
    slots: slots.map((t) => ({
      id: t.id,
      startsAt: iso(t.starts_at),
      endsAt: iso(t.ends_at),
      available: t.available === 1,
    })),
  };
}

export type CreateResult = { replayed: boolean; token: string; booking: Booking };

/**
 * Retry semantics: the same Idempotency-Key with the same details returns the
 * original booking and link. The same key with different details is rejected.
 * Failed attempts store nothing, so they do not use up a key.
 */
export function createBooking(
  db: DatabaseSync,
  options: { secret: string; idempotencyKey: string; request: BookingRequest; now?: number },
): CreateResult {
  const { secret, request, now = Date.now() } = options;
  const keyHash = sha256(options.idempotencyKey);
  const requestHash = sha256(
    JSON.stringify([request.serviceId, request.slotId, request.name, request.email]),
  );

  return transaction(db, () => {
    const earlier = db
      .prepare("SELECT request_hash, token_nonce FROM bookings WHERE idempotency_key_hash = ?")
      .get(keyHash) as { request_hash: string; token_nonce: string } | undefined;

    // Checked before availability: a slot held by this very request is not a conflict.
    if (earlier) {
      if (earlier.request_hash !== requestHash) throw new BookingError("idempotency_key_reused");
      const token = deriveToken(secret, earlier.token_nonce);
      return { replayed: true, token, booking: getBooking(db, token, now) };
    }

    const service = db
      .prepare("SELECT price_paise, duration_minutes FROM services WHERE id = ?")
      .get(request.serviceId) as { price_paise: number; duration_minutes: number } | undefined;
    if (!service) throw new BookingError("invalid_request", { serviceId: "Choose a service." });

    const slot = db.prepare("SELECT starts_at FROM slots WHERE id = ?").get(request.slotId) as
      | { starts_at: number }
      | undefined;
    if (!slot || slot.starts_at <= now) throw new BookingError("slot_unavailable");

    const holder = db
      .prepare("SELECT 1 FROM bookings WHERE slot_id = ? AND status = 'confirmed'")
      .get(request.slotId);
    if (holder) throw new BookingError("slot_taken");

    const nonce = newNonce();
    const token = deriveToken(secret, nonce);
    db.prepare(
      `INSERT INTO bookings (reference, slot_id, service_id, price_paise, duration_minutes,
         customer_name, customer_email, status, created_at, idempotency_key_hash,
         request_hash, token_nonce, token_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?, ?, ?)`,
    ).run(
      newReference(),
      request.slotId,
      request.serviceId,
      service.price_paise,
      service.duration_minutes,
      request.name,
      request.email,
      now,
      keyHash,
      requestHash,
      nonce,
      sha256(token),
    );

    return { replayed: false, token, booking: getBooking(db, token, now) };
  });
}

/** The token is the only way in. Looking up by its hash also avoids timing leaks. */
export function getBooking(db: DatabaseSync, token: string, now = Date.now()): Booking {
  const row = db.prepare(`${SELECT_BOOKING} WHERE b.token_hash = ?`).get(sha256(token)) as
    | BookingRow
    | undefined;
  if (!row) throw new BookingError("not_found");
  return toBooking(row, now);
}

/** Safe to repeat: cancelling an already cancelled booking returns it unchanged. */
export function cancelBooking(db: DatabaseSync, token: string, now = Date.now()): Booking {
  return transaction(db, () => {
    const booking = getBooking(db, token, now);
    if (booking.status === "cancelled") return booking;
    if (!booking.canCancel) throw new BookingError("too_late_to_cancel");
    db.prepare(
      "UPDATE bookings SET status = 'cancelled', cancelled_at = ? WHERE token_hash = ?",
    ).run(now, sha256(token));
    return getBooking(db, token, now);
  });
}
