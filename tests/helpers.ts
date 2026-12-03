import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Worker } from "node:worker_threads";
import { getAvailability } from "../src/server/bookings.ts";
import { openDatabase } from "../src/server/db.ts";
import { seedDatabase } from "../src/server/seed.ts";
import type { BookingRequest } from "../src/lib/types.ts";

export const SECRET = "test-secret-that-is-at-least-32-characters-long";

export function tempDatabase() {
  const dir = mkdtempSync(join(tmpdir(), "mend-test-"));
  const path = join(dir, "test.db");
  const db = openDatabase(path);
  seedDatabase(db);
  return {
    db,
    path,
    cleanup() {
      if (db.isOpen) db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function requestFor(slotId: string, who = "asha"): BookingRequest {
  return { serviceId: "phone-diagnosis", slotId, name: `${who} Test`, email: `${who}@example.com` };
}

export function firstSlotId(db: ReturnType<typeof openDatabase>): string {
  return getAvailability(db).slots[0].id;
}

export const newKey = () => randomUUID();

type Attempt = { idempotencyKey: string; request: BookingRequest };
export type Outcome = { outcome: string; token?: string };

/** Starts one worker per attempt, waits until all are ready, then releases them at once. */
export async function race(path: string, attempts: Attempt[]): Promise<Outcome[]> {
  const gate = new SharedArrayBuffer(4);
  const workers = attempts.map(
    (attempt) =>
      new Worker(new URL("./booking-worker.ts", import.meta.url), {
        workerData: { path, secret: SECRET, gate, ...attempt },
        execArgv: ["--disable-warning=ExperimentalWarning"],
      }),
  );

  const ready: Promise<void>[] = [];
  const results = workers.map((worker) => {
    let markReady!: () => void;
    ready.push(new Promise<void>((resolve) => (markReady = resolve)));
    return new Promise<Outcome>((resolve, reject) => {
      worker.on("message", (message) => (message.ready ? markReady() : resolve(message)));
      worker.on("error", reject);
    });
  });

  await Promise.all(ready);
  const flag = new Int32Array(gate);
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
  return Promise.all(results);
}
