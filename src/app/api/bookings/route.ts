import { createBooking } from "../../../server/bookings.ts";
import { getDb } from "../../../server/db.ts";
import { handle, json, readJson } from "../../../server/http.ts";
import { appSecret } from "../../../server/tokens.ts";
import { parseBookingRequest, parseIdempotencyKey } from "../../../server/validation.ts";

/** Create a booking. 201 when new, 200 when a retry replays an earlier success. */
export function POST(request: Request) {
  return handle(async () => {
    const idempotencyKey = parseIdempotencyKey(request.headers.get("idempotency-key"));
    const result = createBooking(getDb(), {
      secret: appSecret(),
      idempotencyKey,
      request: parseBookingRequest(await readJson(request)),
    });
    return json({ token: result.token, booking: result.booking }, result.replayed ? 200 : 201);
  });
}
