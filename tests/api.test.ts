/** The route handlers themselves: status codes, response bodies and logging. */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as getAvailabilityRoute } from "../src/app/api/availability/route.ts";
import { POST as cancelRoute } from "../src/app/api/booking/cancel/route.ts";
import { GET as getBookingRoute } from "../src/app/api/booking/route.ts";
import { POST as createRoute } from "../src/app/api/bookings/route.ts";
import { getDb } from "../src/server/db.ts";
import { seedDatabase } from "../src/server/seed.ts";
import { SECRET } from "./helpers.ts";

const dir = mkdtempSync(join(tmpdir(), "mend-api-"));

beforeAll(() => {
  process.env.DATABASE_PATH = join(dir, "api.db");
  process.env.APP_SECRET = SECRET;
  seedDatabase(getDb());
});
afterAll(() => {
  getDb().close();
  rmSync(dir, { recursive: true, force: true });
});

const post = (body: unknown, key: string = randomUUID()) =>
  createRoute(
    new Request("http://test/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

const withToken = (token: string, method = "GET") =>
  new Request("http://test/api/booking", { method, headers: { Authorization: `Bearer ${token}` } });

const slots = async () => (await (await getAvailabilityRoute()).json()).slots;

const customer = (slotId: string, who = "asha") => ({
  serviceId: "laptop-diagnosis",
  slotId,
  name: `${who} Test`,
  email: `${who}@example.com`,
});

describe("HTTP API", () => {
  it("creates (201), replays (200), reads, cancels, and shows the slot again", async () => {
    const [slot] = await slots();
    const key = randomUUID();
    const created = await post(customer(slot.id), key);
    const replay = await post(customer(slot.id), key);
    expect([created.status, replay.status]).toEqual([201, 200]);

    const { token } = await created.json();
    expect((await replay.json()).token).toBe(token);

    const read = await getBookingRoute(withToken(token));
    expect(read.headers.get("cache-control")).toBe("no-store");
    expect((await read.json()).booking).toMatchObject({ status: "confirmed", pricePaise: 49_900 });

    const cancelled = await cancelRoute(withToken(token, "POST"));
    expect((await cancelled.json()).booking.status).toBe("cancelled");
    expect((await slots())[0]).toMatchObject({ id: slot.id, available: true });
  });

  it("answers a conflict with fresh availability and nobody else's details", async () => {
    const slot = (await slots())[1];
    await post(customer(slot.id, "private-person"));
    const conflict = await post(customer(slot.id, "ravi"));
    const text = await conflict.text();

    expect(conflict.status).toBe(409);
    expect(JSON.parse(text).error).toBe("slot_taken");
    expect(
      JSON.parse(text).availability.slots.find((s: { id: string }) => s.id === slot.id).available,
    ).toBe(false);
    expect(text).not.toContain("private-person");
  });

  it("rejects bad input with field errors, and missing or wrong tokens with 404", async () => {
    const invalid = await post({ name: "", email: "nope" });
    expect(invalid.status).toBe(400);
    expect(Object.keys((await invalid.json()).fields)).toContain("email");
    expect((await post("{not json")).status).toBe(400);

    expect((await getBookingRoute(new Request("http://test/api/booking"))).status).toBe(404);
    expect((await getBookingRoute(withToken("x".repeat(43)))).status).toBe(404);
    expect((await cancelRoute(withToken("1", "POST"))).status).toBe(404);
  });

  it("hides internals on a server error and logs no customer details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const secret = process.env.APP_SECRET;
    delete process.env.APP_SECRET;
    const slot = (await slots())[2];

    const response = await post(customer(slot.id, "logcheck"));
    process.env.APP_SECRET = secret;

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "server_error" });
    expect(log.mock.calls.flat().join(" ")).not.toContain("logcheck");
    log.mockRestore();
  });
});
