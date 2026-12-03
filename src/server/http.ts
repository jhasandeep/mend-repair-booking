import { getAvailability } from "./bookings.ts";
import { getDb } from "./db.ts";
import { BookingError } from "./errors.ts";

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function bearerToken(request: Request): string {
  const match = /^Bearer ([A-Za-z0-9_-]{20,128})$/.exec(request.headers.get("authorization") ?? "");
  // A missing or malformed token looks the same as an unknown one.
  if (!match) throw new BookingError("not_found");
  return match[1];
}

export async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new BookingError("invalid_request");
  }
  const raw = await request.text();
  if (raw.length > 4_000) throw new BookingError("invalid_request");
  try {
    return JSON.parse(raw);
  } catch {
    throw new BookingError("invalid_request");
  }
}

/** Turns thrown errors into responses. Customer details never reach a log line. */
export async function handle(work: () => Response | Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof BookingError) {
      const lostSlot = error.code === "slot_taken" || error.code === "slot_unavailable";
      return json(
        {
          error: error.code,
          fields: error.fields,
          // Send fresh times along with a conflict so recovery needs no second request.
          availability: lostSlot ? getAvailability(getDb()) : undefined,
        },
        error.status,
      );
    }
    // Name and code only: messages and stacks could echo input values.
    const { name, code } = error as { name?: string; code?: string };
    console.error(`[api] unexpected failure: ${name ?? "Error"} ${code ?? ""}`.trim());
    return json({ error: "server_error" }, 500);
  }
}
