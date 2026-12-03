import type { BookingRequest, FieldErrors } from "../lib/types.ts";
import { emailError, nameError } from "../lib/validate.ts";
import { BookingError } from "./errors.ts";

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/**
 * Picks out exactly the four fields a customer may supply. Anything else in the
 * body (price, duration, status...) is dropped here and never reaches the database.
 */
export function parseBookingRequest(body: unknown): BookingRequest {
  const source = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const request: BookingRequest = {
    serviceId: text(source.serviceId),
    slotId: text(source.slotId),
    name: text(source.name),
    email: text(source.email).toLowerCase(),
  };

  const fields: FieldErrors = {};
  if (!request.serviceId) fields.serviceId = "Choose a service.";
  if (!request.slotId) fields.slotId = "Choose an appointment time.";
  const name = nameError(request.name);
  if (name) fields.name = name;
  const email = emailError(request.email);
  if (email) fields.email = email;

  if (Object.keys(fields).length > 0) throw new BookingError("invalid_request", fields);
  return request;
}

export function parseIdempotencyKey(value: string | null): string {
  if (!value || !/^[A-Za-z0-9_-]{16,128}$/.test(value)) throw new BookingError("invalid_request");
  return value;
}
