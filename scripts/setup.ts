import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";

if (existsSync(".env.local")) {
  console.log(".env.local already exists; keeping it.");
} else {
  writeFileSync(
    ".env.local",
    `APP_SECRET=${randomBytes(32).toString("hex")}\nDATABASE_PATH=./data/repair.db\n`,
  );
  console.log("Created .env.local with a new random APP_SECRET.");
}

await import("./seed.ts");
