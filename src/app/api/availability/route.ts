import { getAvailability } from "../../../server/bookings.ts";
import { getDb } from "../../../server/db.ts";
import { handle, json } from "../../../server/http.ts";

export const dynamic = "force-dynamic";

export function GET() {
  return handle(() => json(getAvailability(getDb())));
}
