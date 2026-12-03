/**
 * A booking "attempt" is one set of details plus the idempotency key sent with it.
 * It is kept in sessionStorage until the server gives a definite answer, so a lost
 * reply can be retried safely, even after a page reload.
 */
import type { BookingRequest } from "./types.ts";

export type Attempt = { request: BookingRequest; key: string };

const STORAGE_KEY = "mend.attempt";

/** crypto.randomUUID needs HTTPS; getRandomValues also works on a phone over plain LAN HTTP. */
function newKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

const normalise = (r: BookingRequest) =>
  JSON.stringify([r.serviceId, r.slotId, r.name.trim(), r.email.trim().toLowerCase()]);

/** Same details keep the same key; any change is a new intention and gets a new one. */
export function attemptFor(request: BookingRequest, previous: Attempt | null): Attempt {
  if (previous && normalise(previous.request) === normalise(request)) return previous;
  return { request, key: newKey() };
}

export function saveAttempt(attempt: Attempt | null): void {
  try {
    if (attempt) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(attempt));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked. Retries within this page still reuse the key.
  }
}

const BOOKED_KEY = "mend.justBooked";

/** Lets the booking page greet a brand-new booking differently from a reopened one. */
export function markJustBooked(reference: string): void {
  try {
    sessionStorage.setItem(BOOKED_KEY, reference);
  } catch {
    // Only the greeting is lost; the booking page works without it.
  }
}

/** True once: reading it clears it, so a reload shows the ordinary heading. */
export function takeJustBooked(reference: string): boolean {
  try {
    if (sessionStorage.getItem(BOOKED_KEY) !== reference) return false;
    sessionStorage.removeItem(BOOKED_KEY);
    return true;
  } catch {
    return false;
  }
}

export function loadAttempt(): Attempt | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
    return value?.key && value?.request?.slotId ? (value as Attempt) : null;
  } catch {
    return null;
  }
}
