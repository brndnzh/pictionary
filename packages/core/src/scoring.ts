import { pickIndex, rankOrder, winnerIndex } from "./rules/fairplay.mjs";
import type { Database, Drawing } from "./store";
import type { Credit } from "./types";

export function poolDrawings(db: Database, dayId: string) {
  return db.drawings.filter((drawing) => drawing.dayId === dayId && drawing.status === "pool");
}

function speedOf(drawing: Drawing) {
  if (!drawing.correctTimeCount) return 0.5;
  return Math.min(1, Math.max(0, 1 - drawing.correctTimeSumMs / drawing.correctTimeCount / 30_000));
}

export function evidenceOf(drawing: Drawing) {
  return {
    k: drawing.correctCount + drawing.ratingGood,
    n: drawing.shownCount + drawing.ratingGood + drawing.ratingBad,
    speed: speedOf(drawing),
  };
}

export function ranked(pool: Drawing[]): Drawing[] {
  return rankOrder(pool.map(evidenceOf)).map((index: number) => pool[index]);
}

export function bestDrawing(pool: Drawing[]) {
  if (pool.length === 0) return null;
  return pool[winnerIndex(pool.map(evidenceOf))];
}

export function pickDrawing(pool: Drawing[]) {
  return pool[pickIndex(pool.map(evidenceOf), Math.random)];
}

/** 1-based place among the day's pool, or null if it isn't in the pool. */
export function dayRank(db: Database, drawing: Drawing) {
  const place = ranked(poolDrawings(db, drawing.dayId)).findIndex((item) => item.id === drawing.id);
  return place < 0 ? null : place + 1;
}

export function percentOf(drawing: Drawing) {
  return drawing.shownCount ? Math.round((100 * drawing.correctCount) / drawing.shownCount) : null;
}

export function averageSeconds(drawing: Drawing) {
  return drawing.correctTimeCount ? Math.round(drawing.correctTimeSumMs / drawing.correctTimeCount / 100) / 10 : null;
}

export function creditOf(drawing: Drawing): Credit {
  const linkable = drawing.userId != null && drawing.username !== "Anonymous";
  return { username: drawing.username, artist: linkable ? drawing.username : null };
}
