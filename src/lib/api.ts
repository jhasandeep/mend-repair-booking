import type {
  Availability,
  Booking,
  BookingRequest,
  ErrorCode,
  FieldErrors,
} from "./types.ts";

export type Failure = {
  ok: false;
  /** "network" means no reply arrived: the request may or may not have happened. */
  error: ErrorCode | "network";
  fields?: FieldErrors;
  availability?: Availability;
};

export type Result<T> = { ok: true; data: T } | Failure;

async function call<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  let response: Response;
  try {
    response = await fetch(path, { cache: "no-store", signal: AbortSignal.timeout(10_000), ...init });
  } catch {
    return { ok: false, error: "network" };
  }
  const body = await response.json().catch(() => null);
  if (response.ok && body) return { ok: true, data: body as T };
  return {
    ok: false,
    error: body?.error ?? "server_error",
    fields: body?.fields,
    availability: body?.availability,
  };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

export const fetchAvailability = () => call<Availability>("/api/availability");

export const sendBooking = (request: BookingRequest, idempotencyKey: string) =>
  call<{ token: string; booking: Booking }>("/api/bookings", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(request),
  });

export const fetchBooking = (token: string) =>
  call<{ booking: Booking }>("/api/booking", { headers: auth(token) });

export const cancelBooking = (token: string) =>
  call<{ booking: Booking }>("/api/booking/cancel", { method: "POST", headers: auth(token) });
