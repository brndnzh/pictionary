import { wordForNumber } from "../rules/words.mjs";
import { fileDbLabel, mutateFileDb, readFileDb } from "./file";
import type { Database, Day } from "./schema";

export * from "./schema";

export function emptyDatabase(): Database {
  const day: Day = {
    id: crypto.randomUUID(),
    number: 1,
    word: wordForNumber(1),
    date: null,
    createdAt: new Date().toISOString(),
  };
  return {
    version: 2,
    users: [],
    sessions: [],
    days: [day],
    drawings: [],
    plays: [],
    ratings: [],
    reports: [],
    queue: [],
    settings: { currentDayId: day.id, bypassReview: false },
  };
}

function usingPostgres() {
  return Boolean(process.env.DATABASE_URL);
}

export async function readDb(): Promise<Database> {
  if (!usingPostgres()) return readFileDb(emptyDatabase);
  const { readPostgres } = await import("./postgres");
  return readPostgres(emptyDatabase);
}

/** Runs fn on the whole save inside one lock, then writes it back. */
export async function mutate<T>(fn: (db: Database) => T): Promise<T> {
  if (!usingPostgres()) return mutateFileDb(emptyDatabase, fn);
  const { mutatePostgres } = await import("./postgres");
  return mutatePostgres(emptyDatabase, fn);
}

export type StoreInfo = { kind: "file"; where: string } | { kind: "postgres"; where: string };

export function storeInfo(): StoreInfo {
  const url = process.env.DATABASE_URL;
  if (!url) return { kind: "file", where: fileDbLabel() };
  let where = "Postgres";
  try {
    const parsed = new URL(url);
    where = `${parsed.hostname}${parsed.pathname}`;
  } catch {
    /* keep the generic label */
  }
  return { kind: "postgres", where };
}
