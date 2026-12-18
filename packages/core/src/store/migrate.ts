import { PIXEL_COUNT } from "../rules/palette.mjs";
import { HOUSE_BYLINE, houseDrawing, type Database } from "./schema";

type Loose = Record<string, unknown>;

/**
 * Brings any older save up to the current shape. Safe to run on a current one.
 * Version 1 kept the editor as an account: queued pictures were drawings by that
 * account, and settings held its id. Version 2 has house drawings with no account.
 */
export function migrate(input: unknown): Database {
  const db = input as Database & Loose;
  const settings = (db.settings ?? {}) as Loose;
  db.settings = {
    currentDayId: String(settings.currentDayId ?? db.days?.[0]?.id ?? ""),
    bypassReview: Boolean(settings.bypassReview),
  };
  db.users ??= [];
  db.sessions ??= [];
  db.days ??= [];
  db.drawings ??= [];
  db.plays ??= [];
  db.ratings ??= [];
  db.reports ??= [];
  db.queue ??= [];

  for (const user of db.users) user.banned ??= false;
  for (const play of db.plays) play.guessMs ??= null;
  for (const report of db.reports) report.open ??= true;

  for (const raw of db.drawings as unknown as Loose[]) {
    raw.ratingGood ??= 0;
    raw.ratingBad ??= 0;
    raw.correctTimeSumMs ??= 0;
    raw.correctTimeCount ??= 0;
    if (!Array.isArray(raw.cells) || raw.cells.length !== PIXEL_COUNT) raw.cells = new Array(PIXEL_COUNT).fill(0);
    const house = Boolean(raw.house ?? raw.seed);
    raw.house = house;
    delete raw.seed;
    if (house) {
      raw.userId = null;
      raw.username = HOUSE_BYLINE;
    }
  }

  const houseIds = new Set(db.drawings.filter((drawing) => drawing.house).map((drawing) => drawing.id));
  for (const play of db.plays) {
    if (play.drawingId && houseIds.has(play.drawingId)) play.drawingId = null;
  }

  for (const raw of db.days as unknown as Loose[]) {
    raw.date ??= null;
    const pending = raw.seedCells;
    delete raw.seedCells;
    if (Array.isArray(pending) && !db.drawings.some((drawing) => drawing.dayId === raw.id && drawing.house)) {
      db.drawings.push(houseDrawing(String(raw.id), pending as number[]));
    }
  }

  db.version = 2;
  return db as Database;
}
