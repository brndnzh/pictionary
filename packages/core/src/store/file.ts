import fs from "fs";
import path from "path";
import { migrate } from "./migrate";
import { dataDir } from "./paths";
import type { Database } from "./schema";

function dbPath() {
  return path.join(dataDir(), "db.json");
}

function lockPath() {
  return path.join(dataDir(), "db.lock");
}

function pidAlive(pid: number) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function sleep(ms: number) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    /* short wait for the other process */
  }
}

/** The web app and the editor are separate processes, so the lock is a file. */
function acquireLock() {
  fs.mkdirSync(dataDir(), { recursive: true });
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const fd = fs.openSync(lockPath(), "wx");
      fs.writeFileSync(fd, String(process.pid));
      fs.closeSync(fd);
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      try {
        const owner = Number(fs.readFileSync(lockPath(), "utf8"));
        if (!pidAlive(owner)) fs.rmSync(lockPath(), { force: true });
      } catch {
        /* the lock vanished between checks */
      }
      sleep(20);
    }
  }
  throw new Error("Could not lock the local game database.");
}

function releaseLock() {
  fs.rmSync(lockPath(), { force: true });
}

function write(db: Database) {
  const file = dbPath();
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  try {
    fs.renameSync(tmp, file);
  } catch {
    fs.rmSync(file, { force: true });
    fs.renameSync(tmp, file);
  }
}

function load(seed: () => Database): Database {
  const file = dbPath();
  if (!fs.existsSync(file)) {
    const fresh = seed();
    write(fresh);
    return fresh;
  }
  return migrate(JSON.parse(fs.readFileSync(file, "utf8")));
}

export function readFileDb(seed: () => Database): Database {
  acquireLock();
  try {
    return load(seed);
  } finally {
    releaseLock();
  }
}

export function mutateFileDb<T>(seed: () => Database, fn: (db: Database) => T): T {
  acquireLock();
  try {
    const db = load(seed);
    const result = fn(db);
    write(db);
    return result;
  } finally {
    releaseLock();
  }
}

export function fileDbLabel() {
  return dbPath();
}
