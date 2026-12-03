/**
 * One "server process" racing for a slot: its own thread and its own SQLite
 * connection, released together with the others by a shared barrier.
 */
import { parentPort, workerData } from "node:worker_threads";
import { createBooking } from "../src/server/bookings.ts";
import { openDatabase } from "../src/server/db.ts";
import type { BookingRequest } from "../src/lib/types.ts";

const { path, secret, idempotencyKey, request, gate } = workerData as {
  path: string;
  secret: string;
  idempotencyKey: string;
  request: BookingRequest;
  gate: SharedArrayBuffer;
};

const db = openDatabase(path);
const flag = new Int32Array(gate);
parentPort!.postMessage({ ready: true });
Atomics.wait(flag, 0, 0);

try {
  const result = createBooking(db, { secret, idempotencyKey, request });
  parentPort!.postMessage({ outcome: result.replayed ? "replayed" : "created", token: result.token });
} catch (error) {
  parentPort!.postMessage({ outcome: (error as { code?: string }).code ?? String(error) });
} finally {
  db.close();
}
