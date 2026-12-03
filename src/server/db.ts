import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS services (
    id               TEXT PRIMARY KEY,
    name             TEXT NOT NULL,
    price_paise      INTEGER NOT NULL CHECK (price_paise > 0),
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes = 30),
    position         INTEGER NOT NULL
  ) STRICT;

  -- One shared technician: a slot is a point in that single calendar.
  CREATE TABLE IF NOT EXISTS slots (
    id        TEXT PRIMARY KEY,
    starts_at INTEGER NOT NULL UNIQUE,
    ends_at   INTEGER NOT NULL CHECK (ends_at > starts_at)
  ) STRICT;

  CREATE TABLE IF NOT EXISTS bookings (
    id                   INTEGER PRIMARY KEY,
    reference            TEXT NOT NULL UNIQUE,
    slot_id              TEXT NOT NULL REFERENCES slots(id),
    service_id           TEXT NOT NULL REFERENCES services(id),
    price_paise          INTEGER NOT NULL,
    duration_minutes     INTEGER NOT NULL,
    customer_name        TEXT NOT NULL,
    customer_email       TEXT NOT NULL,
    status               TEXT NOT NULL CHECK (status IN ('confirmed', 'cancelled')),
    created_at           INTEGER NOT NULL,
    cancelled_at         INTEGER,
    idempotency_key_hash TEXT NOT NULL UNIQUE,
    request_hash         TEXT NOT NULL,
    token_nonce          TEXT NOT NULL,
    token_hash           TEXT NOT NULL UNIQUE
  ) STRICT;

  -- THE invariant: at most one confirmed booking per slot. Cancelled rows are kept
  -- as history and drop out of the index, which is what releases the slot.
  CREATE UNIQUE INDEX IF NOT EXISTS one_confirmed_booking_per_slot
    ON bookings (slot_id) WHERE status = 'confirmed';
`;

export function openDatabase(path: string): DatabaseSync {
  if (path !== ":memory:") mkdirSync(dirname(resolve(path)), { recursive: true });
  const db = new DatabaseSync(path);
  // busy_timeout first, so concurrent openers wait instead of failing.
  db.exec("PRAGMA busy_timeout = 5000");
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(SCHEMA);
  return db;
}

export function databasePath(): string {
  return process.env.DATABASE_PATH || "./data/repair.db";
}

const globalStore = globalThis as typeof globalThis & { __mendDb?: DatabaseSync };

/** One connection per server process, kept on globalThis so dev hot reloads reuse it. */
export function getDb(): DatabaseSync {
  return (globalStore.__mendDb ??= openDatabase(databasePath()));
}

/**
 * BEGIN IMMEDIATE takes SQLite's write lock up front, so a read-then-write inside
 * `work` cannot interleave with another writer, even from another process.
 */
export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
