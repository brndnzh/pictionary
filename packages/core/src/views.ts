/** Read-only data for the public site's pages. Nothing here writes except the day rollover. */
import { containsProfanity } from "./rules/fairplay.mjs";
import { renderGridPng } from "./rules/grid.mjs";
import { currentDay, dayById, syncClock } from "./calendar";
import { playFor, streakOf } from "./play";
import { averageSeconds, bestDrawing, creditOf, dayRank, percentOf, poolDrawings, ranked } from "./scoring";
import { readDb, type Database } from "./store";
import type { HomeData } from "./types";

function bestOfDay(db: Database, dayId: string) {
  return bestDrawing(poolDrawings(db, dayId));
}

export async function getHome(userId: string | null): Promise<HomeData> {
  await syncClock();
  const db = await readDb();
  const day = currentDay(db);
  const user = userId ? db.users.find((item) => item.id === userId) ?? null : null;
  const play = userId ? playFor(db, userId, day.id) : null;
  const previous = db.days.find((item) => item.number === day.number - 1) ?? null;
  let yesterday: HomeData["yesterday"] = { kind: "none" };
  if (previous) {
    const best = bestOfDay(db, previous.id);
    yesterday = best
      ? {
          kind: "drawing",
          dayNumber: previous.number,
          word: previous.word,
          drawingId: best.id,
          ...creditOf(best),
          correctCount: best.correctCount,
          shownCount: best.shownCount,
        }
      : { kind: "empty", dayNumber: previous.number };
  }
  const recent = db.days
    .filter((item) => item.number < day.number)
    .sort((a, b) => b.number - a.number)
    .flatMap((item) => {
      const best = bestOfDay(db, item.id);
      return best ? [{ dayNumber: item.number, word: item.word, drawingId: best.id, ...creditOf(best) }] : [];
    })
    .slice(0, 8);
  return {
    dayNumber: day.number,
    poolCount: poolDrawings(db, day.id).length,
    played: play?.phase === "done",
    username: user?.username ?? null,
    isGuest: user?.isGuest ?? false,
    yesterday,
    recent,
  };
}

/** Today's drawings, for players who have finished today's round. */
export async function getBoard(userId: string | null) {
  await syncClock();
  const db = await readDb();
  const day = currentDay(db);
  const play = userId ? playFor(db, userId, day.id) : null;
  if (play?.phase !== "done") return { unlocked: false as const, dayNumber: day.number };
  const held = db.drawings.filter(
    (drawing) => drawing.dayId === day.id && drawing.status !== "pool" && drawing.userId === userId,
  );
  const drawings = [...ranked(poolDrawings(db, day.id)), ...held].map((drawing) => ({
    id: drawing.id,
    ...creditOf(drawing),
    correctCount: drawing.status === "pool" ? drawing.correctCount : 0,
    shownCount: drawing.status === "pool" ? drawing.shownCount : 0,
    yours: drawing.userId === userId,
  }));
  return { unlocked: true as const, dayNumber: day.number, word: day.word, drawings };
}

export async function getAccount(userId: string) {
  await syncClock();
  const db = await readDb();
  const user = db.users.find((item) => item.id === userId);
  if (!user) return null;
  const drawings = db.drawings
    .filter((drawing) => drawing.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((drawing) => {
      const day = dayById(db, drawing.dayId);
      return {
        id: drawing.id,
        word: day?.word ?? null,
        dayNumber: day?.number ?? 0,
        status: drawing.status,
        reason: drawing.reason,
        percent: percentOf(drawing),
        rank: drawing.status === "pool" ? dayRank(db, drawing) : null,
        of: day ? poolDrawings(db, day.id).length : 0,
        seconds: averageSeconds(drawing),
        current: day?.id === db.settings.currentDayId,
      };
    });
  return {
    username: user.username,
    isGuest: user.isGuest,
    streak: streakOf(db, userId),
    drawings,
  };
}

export async function getMuseum() {
  await syncClock();
  const db = await readDb();
  const current = currentDay(db);
  return db.days
    .filter((day) => day.number < current.number)
    .sort((a, b) => b.number - a.number)
    .flatMap((day) => {
      const best = bestOfDay(db, day.id);
      return best ? [{ dayNumber: day.number, word: day.word, drawingId: best.id, ...creditOf(best) }] : [];
    });
}

export async function getArtist(username: string) {
  const name = username.trim();
  if (!/^[a-z0-9_-]{3,16}$/i.test(name)) return null;
  await syncClock();
  const db = await readDb();
  const user = db.users.find((item) => item.usernameKey === name.toLowerCase());
  if (!user) return null;
  const current = currentDay(db);
  const drawings = db.drawings
    .filter((drawing) => drawing.userId === user.id && drawing.status === "pool")
    .flatMap((drawing) => {
      const day = dayById(db, drawing.dayId);
      if (!day || day.number >= current.number) return [];
      return [
        {
          id: drawing.id,
          word: day.word,
          dayNumber: day.number,
          percent: percentOf(drawing),
          rank: dayRank(db, drawing),
          of: poolDrawings(db, day.id).length,
          seconds: averageSeconds(drawing),
        },
      ];
    })
    .sort((a, b) => b.dayNumber - a.dayNumber);
  return { username: user.username, drawings };
}

function topMisses(db: Database, drawingId: string) {
  const counts = new Map<string, { text: string; count: number }>();
  for (const play of db.plays) {
    if (play.shownDrawingId !== drawingId || play.guessCorrect !== false) continue;
    const text = (play.guess ?? "").trim().replace(/\s+/g, " ");
    if (!text || containsProfanity(text)) continue;
    const key = text.toLowerCase();
    const row = counts.get(key) ?? { text, count: 0 };
    row.count += 1;
    counts.set(key, row);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.text.localeCompare(b.text)).slice(0, 6);
}

/** A finished day's drawings with the wrong guesses each one drew. */
export async function getSaw(number: number) {
  if (!Number.isInteger(number) || number < 1) return null;
  await syncClock();
  const db = await readDb();
  const current = currentDay(db);
  const day = db.days.find((item) => item.number === number);
  if (!day) return null;
  if (day.number >= current.number) return { ready: false as const, dayNumber: day.number };
  return {
    ready: true as const,
    dayNumber: day.number,
    word: day.word,
    drawings: ranked(poolDrawings(db, day.id)).map((drawing) => ({
      id: drawing.id,
      ...creditOf(drawing),
      correctCount: drawing.correctCount,
      shownCount: drawing.shownCount,
      misses: topMisses(db, drawing.id),
    })),
  };
}

/**
 * Who may see a drawing's image. Today's drawings stay hidden until you've played,
 * so nobody can peek at the answer. Your own are always visible to you.
 */
export async function drawingAccess(userId: string | null, drawingId: string): Promise<"ok" | "missing" | "denied"> {
  const db = await readDb();
  const drawing = db.drawings.find((item) => item.id === drawingId);
  const day = drawing ? dayById(db, drawing.dayId) : null;
  if (!drawing || !day) return "missing";
  if (userId && drawing.userId === userId) return "ok";
  if (drawing.status !== "pool") return "denied";
  if (day.number < currentDay(db).number) return "ok";
  const play = userId ? playFor(db, userId, day.id) : null;
  if (!play) return "denied";
  if (play.phase === "done" || play.shownDrawingId === drawing.id) return "ok";
  return "denied";
}

export async function drawingPng(id: string): Promise<Buffer | null> {
  const db = await readDb();
  const drawing = db.drawings.find((item) => item.id === id);
  return drawing ? Buffer.from(renderGridPng(drawing.cells)) : null;
}
