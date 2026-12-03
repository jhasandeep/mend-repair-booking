import { databasePath, openDatabase } from "../src/server/db.ts";
import { seedDatabase } from "../src/server/seed.ts";
import { loadLocalEnv } from "./env.ts";

loadLocalEnv();
const reset = process.argv.includes("--reset");
const db = openDatabase(databasePath());
const created = seedDatabase(db, { reset });
db.close();

console.log(
  created > 0
    ? `Seeded ${created} appointments over the next three days in ${databasePath()}.`
    : "Appointments already exist; nothing changed. `npm run db:reset` makes fresh ones (deletes bookings).",
);
