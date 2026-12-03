import { getBooking } from "../../../server/bookings.ts";
import { getDb } from "../../../server/db.ts";
import { bearerToken, handle, json } from "../../../server/http.ts";

export const dynamic = "force-dynamic";

/** The token travels in a header, not the URL, so it stays out of access logs. */
export function GET(request: Request) {
  return handle(() => json({ booking: getBooking(getDb(), bearerToken(request)) }));
}
