/**
 * One-time copy of the local save (data/db.json) into Postgres. Overwrites what's there.
 *   $env:DATABASE_URL = "postgresql://…"
 *   npm run import-db
 */
import fs from "fs";
import path from "path";
import { migrate } from "../packages/core/src/store/migrate";
import { dataDir } from "../packages/core/src/store/paths";
import { importSnapshot } from "../packages/core/src/store/postgres";

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("Set DATABASE_URL to the Postgres connection string first.");
    process.exit(1);
  }
  const file = path.join(dataDir(), "db.json");
  const db = migrate(JSON.parse(fs.readFileSync(file, "utf8")));
  await importSnapshot(db);
  console.log(`Imported ${db.users.length} accounts, ${db.drawings.length} drawings, ${db.days.length} days.`);
  process.exit(0);
}

void main();
