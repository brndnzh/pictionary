import fs from "fs";
import path from "path";
import { wordForNumber } from "./words.mjs";
import type { GuessReason, ReviewDebug, Stroke } from "./types";

export type User = {
  id: string;
  username: string;
  usernameKey: string;
  passwordHash: string | null;
  isGuest: boolean;
  banned: boolean;
  createdAt: string;
};

export type Session = {
  id: string;
  userId: string;
  tokenHash: string;
  createdAt: string;
};

export type Day = {
  id: string;
  number: number;
  word: string;
  date: string | null;
  seedCells: number[] | null;
  createdAt: string;
};

export type QueueItem = {
  id: string;
  word: string;
  cells: number[] | null;
  createdAt: string;
};

export type Drawing = {
  id: string;
  dayId: string;
  userId: string;
  username: string;
  createdAt: string;
  status: "pool" | "quarantined";
  reason: string | null;
  correctCount: number;
  shownCount: number;
  ratingGood: number;
  ratingBad: number;
  correctTimeSumMs: number;
  correctTimeCount: number;
  seed: boolean;
  cells: number[] | null;
  review: ReviewDebug | null;
};

export type Rating = {
  id: string;
  dayId: string;
  drawingId: string;
  userId: string;
  good: boolean;
  counted: boolean;
  createdAt: string;
};

export type Report = {
  id: string;
  drawingId: string;
  userId: string;
  createdAt: string;
  open: boolean;
};

export type Play = {
  id: string;
  dayId: string;
  userId: string;
  phase: "guess" | "draw" | "review" | "done";
  isFirst: boolean;
  shownDrawingId: string | null;
  guess: string | null;
  guessCorrect: boolean | null;
  guessReason: GuessReason | null;
  guessScored: boolean;
  guessMs: number | null;
  startedAt: string;
  guessDeadline: string | null;
  drawDeadline: string | null;
  drawingId: string | null;
  finishedAt: string | null;
};

export type Settings = {
  currentDayId: string;
  bypassReview: boolean;
  adminUserId: string | null;
};

export type Database = {
  version: 1;
  users: User[];
  sessions: Session[];
  days: Day[];
  drawings: Drawing[];
  plays: Play[];
  ratings: Rating[];
  reports: Report[];
  queue: QueueItem[];
  settings: Settings;
};

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
const LOCK_PATH = path.join(DATA_DIR, "db.lock");
const DRAWING_DIR = path.join(DATA_DIR, "drawings");
const STROKE_DIR = path.join(DATA_DIR, "strokes");

function emptyDatabase(): Database {
  const day: Day = {
    id: crypto.randomUUID(),
    number: 1,
    word: wordForNumber(1),
    date: null,
    seedCells: null,
    createdAt: new Date().toISOString(),
  };
  return {
    version: 1,
    users: [],
    sessions: [],
    days: [day],
    drawings: [],
    plays: [],
    ratings: [],
    reports: [],
    queue: [],
    settings: { currentDayId: day.id, bypassReview: false, adminUserId: null },
  };
}

function ensureDirs() {
  fs.mkdirSync(DRAWING_DIR, { recursive: true });
  fs.mkdirSync(STROKE_DIR, { recursive: true });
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
    /* short local lock wait */
  }
}

function acquireLock() {
  ensureDirs();
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const fd = fs.openSync(LOCK_PATH, "wx");
      fs.writeFileSync(fd, String(process.pid));
      fs.closeSync(fd);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "EEXIST") throw error;
      try {
        const owner = Number(fs.readFileSync(LOCK_PATH, "utf8"));
        if (!pidAlive(owner)) fs.rmSync(LOCK_PATH, { force: true });
      } catch {
        /* the lock vanished between checks */
      }
      sleep(20);
    }
  }
  throw new Error("Could not lock the local game database.");
}

function releaseLock() {
  fs.rmSync(LOCK_PATH, { force: true });
}

function writeDatabase(db: Database) {
  const tmp = `${DB_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  try {
    fs.renameSync(tmp, DB_PATH);
  } catch {
    fs.rmSync(DB_PATH, { force: true });
    fs.renameSync(tmp, DB_PATH);
  }
}

function readUnlocked(): Database {
  ensureDirs();
  if (!fs.existsSync(DB_PATH)) {
    const seeded = emptyDatabase();
    writeDatabase(seeded);
    return seeded;
  }
  const parsed = JSON.parse(fs.readFileSync(DB_PATH, "utf8")) as Database;
  if (!parsed.settings) parsed.settings = { currentDayId: parsed.days[0]?.id ?? "", bypassReview: false, adminUserId: null };
  parsed.settings.adminUserId ??= null;
  parsed.ratings ??= [];
  parsed.reports ??= [];
  parsed.queue ??= [];
  for (const user of parsed.users) user.banned ??= false;
  for (const play of parsed.plays) play.guessMs ??= null;
  for (const report of parsed.reports) report.open ??= true;
  for (const day of parsed.days) {
    day.date ??= null;
    day.seedCells ??= null;
  }
  for (const drawing of parsed.drawings) {
    drawing.ratingGood ??= 0;
    drawing.ratingBad ??= 0;
    drawing.correctTimeSumMs ??= 0;
    drawing.correctTimeCount ??= 0;
    drawing.seed ??= false;
    drawing.cells ??= null;
  }
  return parsed;
}

function readFileDb(): Database {
  acquireLock();
  try {
    return readUnlocked();
  } finally {
    releaseLock();
  }
}

function mutateFile<T>(fn: (db: Database) => T): T {
  acquireLock();
  try {
    const db = readUnlocked();
    const result = fn(db);
    writeDatabase(db);
    return result;
  } finally {
    releaseLock();
  }
}

export async function readDb(): Promise<Database> {
  if (!process.env.DATABASE_URL) return readFileDb();
  const { readDbPg } = await import("./pg");
  return readDbPg(emptyDatabase);
}

export async function mutate<T>(fn: (db: Database) => T): Promise<T> {
  if (!process.env.DATABASE_URL) return mutateFile(fn);
  const { mutatePg } = await import("./pg");
  return mutatePg(emptyDatabase, fn);
}

export function drawingFile(id: string) {
  return path.join(DRAWING_DIR, `${id}.png`);
}

export function strokesFile(id: string) {
  return path.join(STROKE_DIR, `${id}.json`);
}

export function writeDrawingFile(id: string, png: Buffer) {
  try {
    ensureDirs();
    fs.writeFileSync(drawingFile(id), png);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "EROFS" || code === "EPERM" || code === "EACCES") return;
    throw error;
  }
}

export function writeStrokesFile(id: string, strokes: Stroke[]) {
  ensureDirs();
  fs.writeFileSync(strokesFile(id), JSON.stringify(strokes));
}

export function readStrokesFile(id: string): Stroke[] | null {
  const file = strokesFile(id);
  if (!fs.existsSync(file)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Stroke[];
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function removeDrawingArtifacts(id: string) {
  fs.rmSync(drawingFile(id), { force: true });
  fs.rmSync(strokesFile(id), { force: true });
}
