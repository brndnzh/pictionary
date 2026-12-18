/**
 * One-time copy of data/db.json into Postgres.
 *   $env:DATABASE_URL = "postgresql://…"
 *   npm run import-db
 */
import { readFileSync } from "fs";
import { pathToFileURL } from "url";

if (!process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL to the Neon connection string first.");
  process.exit(1);
}

const { importSnapshot } = await import(pathToFileURL(new URL("../src/lib/pg.ts", import.meta.url)).href);
const db = JSON.parse(readFileSync(new URL("../data/db.json", import.meta.url), "utf8"));
for (const play of db.plays ?? []) play.guessMs ??= null;
for (const report of db.reports ?? []) report.open ??= true;
await importSnapshot(db);
console.log(`Imported ${db.users.length} accounts, ${db.drawings.length} drawings, ${db.days.length} days.`);
