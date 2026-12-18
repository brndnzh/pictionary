/**
 * One player's round: guess someone's drawing, then draw your own.
 *
 * A play is the only way a drawing gets made, and there is one play per player per day,
 * so a player can never have two drawings for a day. House drawings from the editor's
 * queue have no player at all.
 */
import { gradeGuess } from "./rules/fairplay.mjs";
import { inkCount, sanitizeCells } from "./rules/palette.mjs";
import { streakCounts } from "./rules/streaks.mjs";
import { currentDay, dayById, openToday } from "./calendar";
import { GameError } from "./errors";
import { reviewCells } from "./review";
import { bestDrawing, creditOf, dayRank, pickDrawing, poolDrawings } from "./scoring";
import { makeDrawing, mutate, type Database, type Drawing, type Play } from "./store";
import type { ClientPlay, GuessReason, ResultView } from "./types";

export const GUESS_MS = 30_000;
export const DRAW_MS = 30_000;
export const GRACE_MS = 3_000;
const STUCK_REVIEW_MS = 5 * 60_000;

export function playFor(db: Database, userId: string, dayId: string) {
  return db.plays.find((play) => play.userId === userId && play.dayId === dayId) ?? null;
}

/** The round a player is in. A round started before midnight can still be finished. */
function livePlay(db: Database, userId: string) {
  const day = currentDay(db);
  const today = playFor(db, userId, day.id);
  if (today) return { play: today, day };
  const open = db.plays
    .filter((play) => play.userId === userId && play.phase !== "done")
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  if (!open) return { play: null, day };
  return { play: open, day: dayById(db, open.dayId) ?? day };
}

export function streakOf(db: Database, userId: string) {
  const today = currentDay(db).number;
  const entries: { number: number; correct: boolean; first: boolean }[] = [];
  for (const play of db.plays) {
    if (play.userId !== userId || play.phase !== "done") continue;
    const day = dayById(db, play.dayId);
    if (!day) continue;
    entries.push({ number: day.number, correct: play.guessCorrect === true, first: play.isFirst });
  }
  return streakCounts(entries, today);
}

function secondsText(ms: number) {
  const seconds = Math.round(ms / 100) / 10;
  return Number.isInteger(seconds) ? seconds.toFixed(0) : String(seconds);
}

function shareLines(dayNumber: number, play: Play, rank: number | null, of: number) {
  const lines = [`pictionary.io No. ${dayNumber}`];
  if (play.isFirst) lines.push("First drawing");
  else if (play.guessCorrect) lines.push(play.guessMs == null ? "Got it" : `Got it in ${secondsText(play.guessMs)}s`);
  else lines.push("Missed it");
  if (rank != null) lines.push(`My drawing #${rank} of ${of}`);
  return lines;
}

function applyGuessScore(db: Database, play: Play, correct: boolean, elapsedMs: number | null = null) {
  if (play.guessScored || !play.shownDrawingId) return;
  play.guessScored = true;
  const drawing = db.drawings.find((item) => item.id === play.shownDrawingId);
  if (!drawing || drawing.status !== "pool") return;
  drawing.shownCount += 1;
  if (!correct) return;
  drawing.correctCount += 1;
  if (elapsedMs != null && elapsedMs >= 0 && elapsedMs <= GUESS_MS) {
    drawing.correctTimeSumMs += elapsedMs;
    drawing.correctTimeCount += 1;
  }
}

function finish(play: Play) {
  play.phase = "done";
  play.finishedAt = play.finishedAt ?? new Date().toISOString();
}

/** Moves a round past any deadline that has run out. */
function advance(db: Database, play: Play) {
  const now = Date.now();
  if (play.phase === "guess" && play.guessDeadline && now > new Date(play.guessDeadline).getTime() + GRACE_MS) {
    play.guess = play.guess ?? "";
    play.guessCorrect = false;
    play.guessReason = "empty";
    applyGuessScore(db, play, false);
    play.phase = "draw";
    play.drawDeadline = new Date(now + DRAW_MS).toISOString();
  }
  if (play.phase === "draw" && play.drawDeadline && now > new Date(play.drawDeadline).getTime() + GRACE_MS) {
    finish(play);
  }
  if (play.phase === "review") {
    const pendingId = play.drawingId;
    const saved = pendingId != null && db.drawings.some((drawing) => drawing.id === pendingId);
    const stuck = play.drawDeadline != null && now > new Date(play.drawDeadline).getTime() + STUCK_REVIEW_MS;
    if (saved || stuck) finish(play);
  }
}

function resultFor(db: Database, play: Play): ResultView {
  const day = dayById(db, play.dayId)!;
  const pool = poolDrawings(db, day.id);
  const best = bestDrawing(pool);
  const yours = play.drawingId ? db.drawings.find((drawing) => drawing.id === play.drawingId) ?? null : null;
  const rank = yours && yours.status === "pool" ? dayRank(db, yours) : null;
  return {
    guess: play.guess,
    guessReason: play.guessReason,
    correct: play.isFirst ? null : play.guessCorrect,
    yourDrawing: yours ? { id: yours.id } : null,
    best: best
      ? { id: best.id, ...creditOf(best), correctCount: best.correctCount, shownCount: best.shownCount }
      : null,
    poolCount: pool.length,
    share: {
      lines: shareLines(day.number, play, rank, pool.length),
      drawingId: yours?.id ?? null,
    },
    streak: streakOf(db, play.userId),
    rate: pool
      .filter((drawing) => drawing.userId !== play.userId)
      .slice(0, 3)
      .map((drawing) => ({ id: drawing.id, ...creditOf(drawing) })),
  };
}

function viewPlay(db: Database, play: Play): ClientPlay {
  const day = dayById(db, play.dayId)!;
  const reveal = play.phase !== "guess";
  const shown = play.shownDrawingId ? db.drawings.find((drawing) => drawing.id === play.shownDrawingId) : null;
  const deadline = play.phase === "guess" ? play.guessDeadline : play.phase === "draw" ? play.drawDeadline : null;
  return {
    dayNumber: day.number,
    phase: play.phase,
    isFirst: play.isFirst,
    deadline,
    word: reveal ? day.word : null,
    shownDrawingId: play.phase === "done" ? null : play.shownDrawingId,
    shownBy: play.phase === "guess" && shown ? creditOf(shown) : null,
    serverNow: new Date().toISOString(),
    result: play.phase === "done" ? resultFor(db, play) : null,
  };
}

function newPlay(db: Database, userId: string, dayId: string): Play {
  const choices = poolDrawings(db, dayId);
  const now = Date.now();
  const shown = choices.length > 0 ? pickDrawing(choices) : null;
  return {
    id: crypto.randomUUID(),
    dayId,
    userId,
    phase: shown ? "guess" : "draw",
    isFirst: !shown,
    shownDrawingId: shown?.id ?? null,
    guess: null,
    guessCorrect: null,
    guessReason: null,
    guessScored: false,
    guessMs: null,
    startedAt: new Date(now).toISOString(),
    guessDeadline: shown ? new Date(now + GUESS_MS).toISOString() : null,
    drawDeadline: shown ? null : new Date(now + DRAW_MS).toISOString(),
    drawingId: null,
    finishedAt: null,
  };
}

export async function startOrResume(userId: string): Promise<ClientPlay> {
  return await mutate((db) => {
    const user = db.users.find((item) => item.id === userId);
    if (!user) throw new GameError("Sign in again.", 401);
    if (user.banned) throw new GameError("This account is banned.", 403);
    openToday(db);
    const day = currentDay(db);
    let play = playFor(db, userId, day.id);
    if (!play) {
      play = newPlay(db, userId, day.id);
      db.plays.push(play);
    } else {
      advance(db, play);
    }
    return viewPlay(db, play);
  });
}

export async function submitGuess(userId: string, rawGuess: string): Promise<ClientPlay> {
  const guess = rawGuess.slice(0, 80);
  return await mutate((db) => {
    const { play, day } = livePlay(db, userId);
    if (!play) throw new GameError("Start the game first.", 409);
    if (play.phase !== "guess") return viewPlay(db, play);
    const late = !play.guessDeadline || Date.now() > new Date(play.guessDeadline).getTime() + GRACE_MS;
    const graded = late
      ? { correct: false, reason: "late" as GuessReason }
      : (gradeGuess(guess, day.word) as { correct: boolean; reason: GuessReason });
    const elapsed = late ? null : Math.max(0, Date.now() - new Date(play.startedAt).getTime());
    play.guess = guess.trim();
    play.guessCorrect = graded.correct;
    play.guessReason = graded.reason;
    play.guessMs = elapsed;
    applyGuessScore(db, play, graded.correct, graded.correct ? elapsed : null);
    play.phase = "draw";
    play.drawDeadline = new Date(Date.now() + DRAW_MS).toISOString();
    return viewPlay(db, play);
  });
}

async function judge(cells: number[], word: string, late: boolean, bypass: boolean) {
  if (late) return { status: "quarantined" as const, reason: "Late.", review: null };
  if (inkCount(cells) < 8) return { status: "quarantined" as const, reason: "Blank.", review: null };
  if (bypass) return { status: "pool" as const, reason: null, review: null };
  try {
    const judged = await reviewCells(cells, word);
    const debug = judged.debug;
    const review: Drawing["review"] = {
      coverage: typeof debug.coverage === "number" ? debug.coverage : undefined,
      colorCount: typeof debug.colorCount === "number" ? debug.colorCount : undefined,
      ocrText: typeof debug.ocrText === "string" ? debug.ocrText.slice(0, 180) : undefined,
      ocrConfidence: typeof debug.ocrConfidence === "number" ? debug.ocrConfidence : undefined,
      nsfw: Array.isArray(debug.nsfw) ? (debug.nsfw as { className: string; probability: number }[]) : undefined,
      error: typeof debug.error === "string" ? debug.error.slice(0, 300) : undefined,
    };
    if (judged.ok) return { status: "pool" as const, reason: null, review };
    return { status: "quarantined" as const, reason: judged.reasons[0] ?? "It stayed out of the pool.", review };
  } catch (error) {
    return {
      status: "quarantined" as const,
      reason: "Review didn't run.",
      review: { error: error instanceof Error ? error.message : "review failed" },
    };
  }
}

/**
 * Takes the round's drawing. The round moves to "review" before the slow check runs,
 * so a second submit for the same round is turned away instead of making a second drawing.
 */
export async function submitDrawing(userId: string, rawCells: unknown): Promise<ClientPlay> {
  const cells = sanitizeCells(rawCells);
  if (!cells) throw new GameError("That grid is the wrong size.");

  const gate = await mutate((db) => {
    const { play, day } = livePlay(db, userId);
    const user = db.users.find((item) => item.id === userId);
    if (!play || !user) throw new GameError("Start the game first.", 409);
    if (play.phase === "done") return { ready: false as const, view: viewPlay(db, play) };
    if (play.phase === "review") throw new GameError("Still saving the drawing.", 409);
    if (play.phase !== "draw") throw new GameError("It isn't time to draw yet.", 409);
    play.phase = "review";
    play.drawingId = crypto.randomUUID();
    return {
      ready: true as const,
      playId: play.id,
      drawingId: play.drawingId,
      dayId: day.id,
      word: day.word,
      username: user.username,
      late: !play.drawDeadline || Date.now() > new Date(play.drawDeadline).getTime() + GRACE_MS,
      bypass: db.settings.bypassReview,
    };
  });
  if (!gate.ready) return gate.view;

  const verdict = await judge(cells, gate.word, gate.late, gate.bypass);

  return await mutate((db) => {
    const play = db.plays.find((item) => item.id === gate.playId);
    if (!play || play.drawingId !== gate.drawingId) throw new GameError("That round disappeared.", 409);
    db.drawings.push(
      makeDrawing({
        id: gate.drawingId,
        dayId: gate.dayId,
        userId,
        username: gate.username,
        cells,
        ...verdict,
      }),
    );
    finish(play);
    return viewPlay(db, play);
  });
}

export async function rateDrawing(userId: string, drawingId: string, good: boolean) {
  return await mutate((db) => {
    const day = currentDay(db);
    const play = playFor(db, userId, day.id);
    if (play?.phase !== "done") throw new GameError("Finish the round first.", 409);
    const drawing = db.drawings.find((item) => item.id === drawingId && item.dayId === day.id && item.status === "pool");
    if (!drawing) throw new GameError("No such drawing.", 404);
    if (drawing.userId === userId) throw new GameError("Not your own.", 400);
    if (db.ratings.some((rating) => rating.userId === userId && rating.drawingId === drawingId)) {
      throw new GameError("Already rated.", 409);
    }
    const mine = db.ratings.filter((rating) => rating.userId === userId && rating.dayId === day.id);
    if (mine.length >= 12) throw new GameError("That's enough for today.", 429);
    const last = mine[mine.length - 1];
    if (last && Date.now() - new Date(last.createdAt).getTime() < 450) throw new GameError("Slow down.", 429);
    const bad = mine.filter((rating) => !rating.good).length;
    const counted = !(mine.length >= 8 && bad / mine.length >= 0.85);
    db.ratings.push({
      id: crypto.randomUUID(),
      dayId: day.id,
      drawingId,
      userId,
      good,
      counted,
      createdAt: new Date().toISOString(),
    });
    if (counted) {
      if (good) drawing.ratingGood += 1;
      else drawing.ratingBad += 1;
    }
    return { counted };
  });
}

export async function reportDrawing(userId: string, drawingId: string) {
  await mutate((db) => {
    if (db.reports.some((report) => report.userId === userId && report.drawingId === drawingId)) return;
    if (!db.drawings.some((drawing) => drawing.id === drawingId)) throw new GameError("No such drawing.", 404);
    db.reports.push({
      id: crypto.randomUUID(),
      drawingId,
      userId,
      createdAt: new Date().toISOString(),
      open: true,
    });
  });
}