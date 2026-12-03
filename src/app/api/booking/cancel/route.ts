import { cancelBooking } from "../../../../server/bookings.ts";
import { getDb } from "../../../../server/db.ts";
import { bearerToken, handle, json } from "../../../../server/http.ts";

export function POST(request: Request) {
  return handle(() => json({ booking: cancelBooking(getDb(), bearerToken(request)) }));
}
