import type { ErrorCode, FieldErrors } from "../lib/types.ts";

const STATUS: Record<ErrorCode, number> = {
  invalid_request: 400,
  not_found: 404,
  slot_taken: 409,
  slot_unavailable: 409,
  too_late_to_cancel: 409,
  idempotency_key_reused: 422,
  server_error: 500,
};

/** An expected failure, safe to describe to the customer. */
export class BookingError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fields?: FieldErrors;

  constructor(code: ErrorCode, fields?: FieldErrors) {
    super(code);
    this.name = "BookingError";
    this.code = code;
    this.status = STATUS[code];
    this.fields = fields;
  }
}
