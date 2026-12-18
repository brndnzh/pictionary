import fs from "fs";
import { gradeGuess, lcbScore, pickIndex, qualityScore, rankOrder, winnerIndex } from "./fairplay.mjs";
import { containsProfanity } from "./fairplay.mjs";
import { streakCounts } from "./streaks.mjs";
import { WORDS, wordForNumber } from "./words.mjs";
import { inkCount, PIXEL_COUNT, sanitizeCells } from "./palette.mjs";
import { renderGridPng } from "./grid.mjs";
import { GameError } from "./auth";
import { reviewDrawing } from "./review-client";
import {
  mutate,
  readDb,
  removeDrawingArtifacts,
  writeDrawingFile,
  readStrokesFile,
  drawingFile,
  type Day,
  type Database,
  type Drawing,
  type Play,
  type QueueItem,
} from "./store";
import type { ClientPlay, GuessReason, HomeData, ResultView } from "./types";

export const GUESS_MS = 30_000;
export const DRAW_MS = 30_000;
export const GRACE_MS = 3_000;

function currentDay(db: Database): Day {
  const day = db.days.find((item) => item.id === db.settings.currentDayId) ?? db.days[db.days.length - 1];
  if (!day) throw new GameError("The local game has no day yet.", 500);
  return day;
}

export function todayKey(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function speedOf(drawing: Drawing) {
  if (!drawing.correctTimeCount) return 0.5;
  return Math.min(1, Math.max(0, 1 - drawing.correctTimeSumMs / drawing.correctTimeCount / 30_000));
}

function placeSeed(db: Database, day: Day, cells: number[]) {
  const admin = db.users.find((user) => user.id === db.settings.adminUserId);
  if (!admin) {
    day.seedCells = cells;
    return;
  }
  if (db.drawings.some((drawing) => drawing.dayId === day.id && drawing.seed)) return;
  db.drawings.push({
    id: crypto.randomUUID(),
    dayId: day.id,
    userId: admin.id,
    username: admin.username,
    createdAt: new Date().toISOString(),
    status: "pool",
    reason: null,
    correctCount: 0,
    shownCount: 0,
    ratingGood: 0,
    ratingBad: 0,
    correctTimeSumMs: 0,
    correctTimeCount: 0,
    seed: true,
    cells,
    review: null,
  });
  day.seedCells = null;
}

function openToday(db: Database) {
  const today = todayKey();
  const day = currentDay(db);
  if (!day.date) {
    day.date = today;
    if (day.seedCells) placeSeed(db, day, day.seedCells);
    return;
  }
  if (day.date >= today) {
    if (day.seedCells) placeSeed(db, day, day.seedCells);
    return;
  }
  startNextDay(db, today);
}

function fallbackWord(db: Database, number: number) {
  const used = new Set(db.days.map((day) => day.word));
  for (const item of db.queue) used.add(item.word);
  for (let offset = 0; offset < WORDS.length; offset += 1) {
    const word = wordForNumber(number + offset);
    if (!used.has(word)) return word;
  }
  return wordForNumber(number);
}

function startNextDay(db: Database, date: string) {
  const number = Math.max(0, ...db.days.map((item) => item.number)) + 1;
  const queued = db.queue.shift() ?? null;
  const next: Day = {
    id: crypto.randomUUID(),
    number,
    word: queued?.word ?? fallbackWord(db, number),
    date,
    seedCells: null,
    createdAt: new Date().toISOString(),
  };
  db.days.push(next);
  db.settings.currentDayId = next.id;
  if (queued?.cells) placeSeed(db, next, queued.cells);
  return next;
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
  const openDay = db.days.find((item) => item.id === open.dayId) ?? day;
  return { play: open, day: openDay };
}

function clockStale(db: Database) {
  const day = currentDay(db);
  if (!day.date || day.date < todayKey()) return true;
  return Boolean(day.seedCells && db.settings.adminUserId);
}

export async function syncClock() {
  const db = await readDb();
  if (!clockStale(db)) return;
  await mutate((live) => {
    if (clockStale(live)) openToday(live);
  });
}

function poolDrawings(db: Database, dayId: string) {
  return db.drawings.filter((drawing) => drawing.dayId === dayId && drawing.status === "pool");
}

function evidenceOf(drawing: Drawing) {
  return {
    k: drawing.correctCount + drawing.ratingGood,
    n: drawing.shownCount + drawing.ratingGood + drawing.ratingBad,
    speed: speedOf(drawing),
  };
}

function streakOf(db: Database, userId: string) {
  const today = currentDay(db).number;
  const entries: { number: number; correct: boolean; first: boolean }[] = [];
  for (const play of db.plays) {
    if (play.userId !== userId || play.phase !== "done") continue;
    const day = db.days.find((item) => item.id === play.dayId);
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
  else if (play.guessCorrect) {
    lines.push(play.guessMs == null ? "Got it" : `Got it in ${secondsText(play.guessMs)}s`);
  } else lines.push("Missed it");
  if (rank != null) lines.push(`My drawing #${rank} of ${of}`);
  return lines;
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
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text))
    .slice(0, 6);
}

function bestDrawing(drawings: Drawing[]) {
  if (drawings.length === 0) return null;
  return drawings[winnerIndex(drawings.map(evidenceOf))];
}

function pickDrawing(drawings: Drawing[]) {
  return drawings[pickIndex(drawings.map(evidenceOf), Math.random())];
}

function playFor(db: Database, userId: string, dayId: string) {
  return db.plays.find((play) => play.userId === userId && play.dayId === dayId) ?? null;
}

/** The picture this account already contributed today, including a queued opening picture. */
function ownDrawing(db: Database, userId: string, dayId: string) {
  return db.drawings.find((drawing) => drawing.userId === userId && drawing.dayId === dayId) ?? null;
}

function finishWithOwn(play: Play, own: Drawing) {
  play.drawingId = own.id;
  play.phase = "done";
  play.drawDeadline = null;
  play.finishedAt = play.finishedAt ?? new Date().toISOString();
}

function applyGuessScore(db: Database, play: Play, correct: boolean, elapsedMs: number | null = null) {
  if (play.guessScored || !play.shownDrawingId) return;
  const drawing = db.drawings.find((item) => item.id === play.shownDrawingId);
  if (!drawing || drawing.status !== "pool") {
    play.guessScored = true;
    return;
  }
  drawing.shownCount += 1;
  if (correct) {
    drawing.correctCount += 1;
    if (elapsedMs != null && elapsedMs >= 0 && elapsedMs <= 30_000) {
      drawing.correctTimeSumMs += elapsedMs;
      drawing.correctTimeCount += 1;
    }
  }
  play.guessScored = true;
}

function expirePlay(db: Database, play: Play) {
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
    play.phase = "done";
    play.finishedAt = new Date(now).toISOString();
  }
}

function resultFor(db: Database, play: Play, userId: string): ResultView {
  const day = db.days.find((item) => item.id === play.dayId)!;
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
      ? {
          id: best.id,
          username: best.username,
          correctCount: best.correctCount,
          shownCount: best.shownCount,
        }
      : null,
    poolCount: pool.length,
    share: {
      lines: shareLines(day.number, play, rank, pool.length),
      drawingId: yours?.id ?? null,
    },
    streak: streakOf(db, play.userId),
    rate: pool
      .filter((drawing) => drawing.userId !== play.userId && drawing.id !== play.drawingId)
      .slice(0, 3)
      .map((drawing) => ({ id: drawing.id, username: drawing.username })),
  };
  void userId;
}

function viewPlay(db: Database, play: Play): ClientPlay {
  const day = db.days.find((item) => item.id === play.dayId)!;
  const reveal = play.phase === "draw" || play.phase === "review" || play.phase === "done";
  const shown = play.shownDrawingId ? db.drawings.find((drawing) => drawing.id === play.shownDrawingId) : null;
  const deadline =
    play.phase === "guess" ? play.guessDeadline : play.phase === "draw" ? play.drawDeadline : null;
  return {
    dayNumber: day.number,
    phase: play.phase,
    isFirst: play.isFirst,
    deadline,
    word: reveal ? day.word : null,
    shownDrawingId: play.phase === "done" ? null : play.shownDrawingId,
    shownBy: play.phase === "guess" ? shown?.username ?? null : null,
    serverNow: new Date().toISOString(),
    result: play.phase === "done" ? resultFor(db, play, play.userId) : null,
  };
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
    const best = bestDrawing(poolDrawings(db, previous.id));
    yesterday = best
      ? {
          kind: "drawing",
          dayNumber: previous.number,
          word: previous.word,
          drawingId: best.id,
          username: best.username,
          correctCount: best.correctCount,
          shownCount: best.shownCount,
        }
      : { kind: "empty", dayNumber: previous.number };
  }
  const recent = db.days
    .filter((item) => item.number < day.number)
    .sort((a, b) => b.number - a.number)
    .flatMap((item) => {
      const best = bestDrawing(poolDrawings(db, item.id));
      if (!best) return [];
      return [
        {
          dayNumber: item.number,
          word: item.word,
          drawingId: best.id,
          username: best.username,
        },
      ];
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

export async function getBoard(userId: string | null) {
  await syncClock();
  const db = await readDb();
  const day = currentDay(db);
  const play = userId ? playFor(db, userId, day.id) : null;
  if (play?.phase !== "done") {
    return { unlocked: false as const, dayNumber: day.number };
  }
  const pool = poolDrawings(db, day.id);
  const ordered = rankOrder(pool.map(evidenceOf)).map((index: number) => pool[index]);
  const held = db.drawings.filter(
    (drawing) => drawing.dayId === day.id && drawing.status !== "pool" && drawing.userId === userId,
  );
  const drawings = [...ordered, ...held].map((drawing) => ({
    id: drawing.id,
    username: drawing.username,
    correctCount: drawing.status === "pool" ? drawing.correctCount : 0,
    shownCount: drawing.status === "pool" ? drawing.shownCount : 0,
    yours: drawing.userId === userId,
  }));
  return { unlocked: true as const, dayNumber: day.number, word: day.word, drawings };
}

function dayRank(db: Database, drawing: Drawing) {
  const pool = poolDrawings(db, drawing.dayId);
  const order = rankOrder(pool.map(evidenceOf));
  const place = order.findIndex((index: number) => pool[index].id === drawing.id);
  return place < 0 ? null : place + 1;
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
      const day = db.days.find((item) => item.id === drawing.dayId);
      const pool = day ? poolDrawings(db, day.id) : [];
      const seconds = drawing.correctTimeCount
        ? Math.round(drawing.correctTimeSumMs / drawing.correctTimeCount / 100) / 10
        : null;
      return {
        id: drawing.id,
        word: day?.word ?? null,
        dayNumber: day?.number ?? 0,
        status: drawing.status,
        reason: drawing.reason,
        percent: drawing.shownCount ? Math.round((100 * drawing.correctCount) / drawing.shownCount) : null,
        rank: drawing.status === "pool" ? dayRank(db, drawing) : null,
        of: pool.length,
        seconds,
        current: day?.id === db.settings.currentDayId,
      };
    });
  return {
    username: user.username,
    isGuest: user.isGuest,
    editor: db.settings.adminUserId === user.id,
    queueLink: db.settings.adminUserId === user.id || (db.settings.adminUserId == null && mayEdit(user)),
    streak: streakOf(db, userId),
    drawings,
  };
}

export async function drawingAccess(userId: string | null, drawingId: string): Promise<"ok" | "missing" | "denied"> {
  const db = await readDb();
  const drawing = db.drawings.find((item) => item.id === drawingId);
  if (!drawing) return "missing";
  if (userId && db.settings.adminUserId === userId) return "ok";
  const day = db.days.find((item) => item.id === drawing.dayId);
  const current = currentDay(db);
  if (!day) return "missing";
  if (userId && drawing.userId === userId) return "ok";
  if (drawing.status !== "pool") return "denied";
  if (day.number < current.number) return "ok";
  const play = userId ? playFor(db, userId, day.id) : null;
  if (!play) return "denied";
  if (play.phase === "done") return "ok";
  if (play.shownDrawingId === drawing.id) return "ok";
  return "denied";
}

export async function strokesFor(userId: string | null, drawingId: string, localDev: boolean) {
  if (!localDev && (await drawingAccess(userId, drawingId)) !== "ok") return null;
  return readStrokesFile(drawingId);
}

export function absoluteDrawingPath(id: string) {
  return drawingFile(id);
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
      const own = ownDrawing(db, userId, day.id);
      const choices = poolDrawings(db, day.id).filter((drawing) => drawing.userId !== userId);
      const now = Date.now();
      play = {
        id: crypto.randomUUID(),
        dayId: day.id,
        userId,
        phase: choices.length > 0 ? "guess" : own ? "done" : "draw",
        isFirst: choices.length === 0,
        shownDrawingId: null,
        guess: null,
        guessCorrect: null,
        guessReason: null,
        guessScored: false,
        guessMs: null,
        startedAt: new Date(now).toISOString(),
        guessDeadline: null,
        drawDeadline: null,
        drawingId: own?.id ?? null,
        finishedAt: null,
      };
      if (choices.length > 0) {
        play.shownDrawingId = pickDrawing(choices).id;
        play.guessDeadline = new Date(now + GUESS_MS).toISOString();
      } else if (own) {
        finishWithOwn(play, own);
      } else {
        play.drawDeadline = new Date(now + DRAW_MS).toISOString();
      }
      db.plays.push(play);
    } else if (play.phase === "draw") {
      const own = ownDrawing(db, userId, day.id);
      if (own) finishWithOwn(play, own);
      else expirePlay(db, play);
    } else if (play.phase === "review") {
      const own = ownDrawing(db, userId, day.id);
      const pendingId = play.drawingId;
      const pendingSaved = pendingId
        ? db.drawings.some((drawing) => drawing.id === pendingId)
        : false;
      if (own && pendingId !== own.id) {
        finishWithOwn(play, own);
      } else if (pendingSaved || (play.drawDeadline && Date.now() > new Date(play.drawDeadline).getTime() + 5 * 60_000)) {
        play.phase = "done";
        play.finishedAt = play.finishedAt ?? new Date().toISOString();
      }
    } else if (play) {
      expirePlay(db, play);
    }
    return viewPlay(db, play);
  });
}

export async function submitGuess(userId: string, rawGuess: string): Promise<ClientPlay> {
  const guess = rawGuess.slice(0, 80);
  return await mutate((db) => {
    const { play, day } = livePlay(db, userId);
    if (!play) throw new GameError("Start the game first.", 409);
    if (play.phase === "review") throw new GameError("Still saving the drawing.", 409);
    if (play.phase !== "guess") return viewPlay(db, play);
    const late = !play.guessDeadline || Date.now() > new Date(play.guessDeadline).getTime() + GRACE_MS;
    const graded = late
      ? { correct: false, reason: "late" as GuessReason }
      : (gradeGuess(guess, day.word) as { correct: boolean; reason: GuessReason });
    play.guess = guess.trim();
    play.guessCorrect = graded.correct;
    play.guessReason = graded.reason;
    const elapsed = late ? null : Math.max(0, Date.now() - new Date(play.startedAt).getTime());
    play.guessMs = elapsed;
    applyGuessScore(db, play, graded.correct, graded.correct ? elapsed : null);
    const own = ownDrawing(db, userId, day.id);
    if (own) finishWithOwn(play, own);
    else {
      play.phase = "draw";
      play.drawDeadline = new Date(Date.now() + DRAW_MS).toISOString();
    }
    return viewPlay(db, play);
  });
}

export async function submitDrawing(userId: string, rawCells: unknown): Promise<ClientPlay> {
  const cells = sanitizeCells(rawCells);
  if (!cells) throw new GameError("That grid is the wrong size.");
  const png = Buffer.from(renderGridPng(cells));
  const blank = inkCount(cells) < 8;
  const gate = await mutate((db) => {
    const { play, day } = livePlay(db, userId);
    const user = db.users.find((item) => item.id === userId);
    if (!play || !user) throw new GameError("Start the game first.", 409);
    if (play.phase === "done") return { already: true as const, playId: play.id };
    const own = ownDrawing(db, userId, day.id);
    if (own) {
      finishWithOwn(play, own);
      return { already: true as const, playId: play.id };
    }
    if (play.phase === "review") throw new GameError("Still saving the drawing.", 409);
    if (play.phase !== "draw") throw new GameError("It isn't time to draw yet.", 409);
    const late = !play.drawDeadline || Date.now() > new Date(play.drawDeadline).getTime() + GRACE_MS;
    const drawingId = crypto.randomUUID();
    play.phase = "review";
    play.drawingId = drawingId;
    return {
      already: false as const,
      playId: play.id,
      drawingId,
      late,
      word: day.word,
      username: user.username,
      dayId: day.id,
      bypass: db.settings.bypassReview,
    };
  });

  if (gate.already) {
    return await mutate((db) => {
      const play = db.plays.find((item) => item.id === gate.playId);
      if (!play) throw new GameError("Start the game first.", 409);
      return viewPlay(db, play);
    });
  }

  writeDrawingFile(gate.drawingId, png);

  let status: "pool" | "quarantined" = "pool";
  let reason: string | null = null;
  let review: Drawing["review"] = null;

  try {
    if (gate.late) {
      status = "quarantined";
      reason = "Late.";
    } else if (blank) {
      status = "quarantined";
      reason = "Blank.";
    } else if (!gate.bypass) {
      const judged = await reviewDrawing(drawingFile(gate.drawingId), gate.word);
      review = {
        coverage: typeof judged.debug.coverage === "number" ? judged.debug.coverage : undefined,
        colorCount: typeof judged.debug.colorCount === "number" ? judged.debug.colorCount : undefined,
        ocrText: typeof judged.debug.ocrText === "string" ? judged.debug.ocrText.slice(0, 180) : undefined,
        ocrConfidence: typeof judged.debug.ocrConfidence === "number" ? judged.debug.ocrConfidence : undefined,
        nsfw: Array.isArray(judged.debug.nsfw)
          ? (judged.debug.nsfw as { className: string; probability: number }[])
          : undefined,
        error: typeof judged.debug.error === "string" ? judged.debug.error.slice(0, 300) : undefined,
      };
      if (!judged.ok) {
        status = "quarantined";
        reason = judged.reasons[0] ?? "It stayed out of the pool.";
      }
    }
  } catch (error) {
    status = "quarantined";
    reason = "Review didn't run.";
    review = { error: error instanceof Error ? error.message : "review failed" };
  }

  return await mutate((db) => {
    const play = db.plays.find((item) => item.drawingId === gate.drawingId);
    if (!play) throw new GameError("That round disappeared.", 409);
    db.drawings.push({
      id: gate.drawingId,
      dayId: gate.dayId,
      userId,
      username: gate.username,
      createdAt: new Date().toISOString(),
      status,
      reason,
      correctCount: 0,
      shownCount: 0,
      ratingGood: 0,
      ratingBad: 0,
      correctTimeSumMs: 0,
      correctTimeCount: 0,
      seed: false,
      cells,
      review,
    });
    play.phase = "done";
    play.finishedAt = new Date().toISOString();
    return viewPlay(db, play);
  });
}

export async function registerOrClaim(
  currentUserId: string | null,
  username: string,
  passwordHash: string,
  display: string,
  key: string,
) {
  return await mutate((db) => {
    if (db.users.some((user) => user.usernameKey === key && user.id !== currentUserId)) {
      throw new GameError("That username is taken.");
    }
    if (currentUserId) {
      const current = db.users.find((user) => user.id === currentUserId);
      if (current?.isGuest) {
        current.username = display;
        current.usernameKey = key;
        current.passwordHash = passwordHash;
        current.isGuest = false;
        for (const drawing of db.drawings) {
          if (drawing.userId === current.id) drawing.username = display;
        }
        return current;
      }
      if (current && !current.isGuest) throw new GameError("You're already logged in.", 409);
    }
    const user = {
      id: crypto.randomUUID(),
      username: display,
      usernameKey: key,
      passwordHash,
      isGuest: false,
      banned: false,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    return user;
  });
}

export async function deleteUser(userId: string) {
  const drawingIds = await mutate((db) => {
    db.users = db.users.filter((user) => user.id !== userId);
    db.sessions = db.sessions.filter((session) => session.userId !== userId);
    db.plays = db.plays.filter((play) => play.userId !== userId);
    for (const drawing of db.drawings) {
      if (drawing.userId === userId) drawing.username = "Anonymous";
    }
    return true;
  });
  return drawingIds;
}

export async function devSnapshot(userId: string | null) {
  const db = await readDb();
  const day = currentDay(db);
  const you = userId ? db.users.find((user) => user.id === userId) ?? null : null;
  const pool = poolDrawings(db, day.id);
  const drawings = db.drawings
    .filter((drawing) => drawing.dayId === day.id)
    .map((drawing) => {
      const stats = evidenceOf(drawing);
      return {
        id: drawing.id,
        username: drawing.username,
        status: drawing.status,
        reason: drawing.reason,
        correctCount: drawing.correctCount,
        shownCount: drawing.shownCount,
        ratingGood: drawing.ratingGood,
        ratingBad: drawing.ratingBad,
        score: lcbScore(stats.k, stats.n),
        weight: null,
        review: drawing.review,
        reports: db.reports.filter((report) => report.drawingId === drawing.id).length,
      };
    });
  const players = [...db.users]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 12)
    .map((user) => ({
      id: user.id,
      username: user.username,
      isGuest: user.isGuest,
      played: db.plays.some((play) => play.userId === user.id && play.dayId === day.id),
    }));
  return {
    dayNumber: day.number,
    word: day.word,
    bypassReview: db.settings.bypassReview,
    poolCount: pool.length,
    you: you ? { id: you.id, username: you.username, isGuest: you.isGuest } : null,
    players,
    drawings,
  };
}

export async function devNewDay() {
  await mutate((db) => {
    startNextDay(db, todayKey());
  });
}

export async function devResetDay() {
  const ids = await mutate((db) => {
    const day = currentDay(db);
    const doomed = db.drawings.filter((drawing) => drawing.dayId === day.id).map((drawing) => drawing.id);
    db.drawings = db.drawings.filter((drawing) => drawing.dayId !== day.id);
    db.plays = db.plays.filter((play) => play.dayId !== day.id);
    return doomed;
  });
  for (const id of ids) removeDrawingArtifacts(id);
}

export async function devSetWord(word: string) {
  const clean = word.trim().toLowerCase();
  if (!/^[a-z]{3,16}$/.test(clean)) throw new GameError("Use one word, 3 to 16 letters.");
  if (containsProfanity(clean)) throw new GameError("Pick a family-friendly word.");
  await mutate((db) => {
    const day = currentDay(db);
    const used =
      db.plays.some((play) => play.dayId === day.id) || db.drawings.some((drawing) => drawing.dayId === day.id);
    if (used) throw new GameError("Reset the day before changing the word.");
    day.word = clean;
  });
}

export async function devSetBypass(on: boolean) {
  await mutate((db) => {
    db.settings.bypassReview = on;
  });
}

export async function devRelease(id: string) {
  await mutate((db) => {
    const drawing = db.drawings.find((item) => item.id === id);
    if (!drawing) throw new GameError("No such drawing.", 404);
    drawing.status = "pool";
    drawing.reason = null;
  });
}

export async function verifyLogin(usernameKey: string, password: string, verify: (password: string, hash: string) => boolean) {
  const db = await readDb();
  const user = db.users.find((item) => item.usernameKey === usernameKey && item.passwordHash);
  if (!user?.passwordHash || !verify(password, user.passwordHash) || user.banned) return null;
  return user;
}

export async function drawingPng(id: string): Promise<Buffer | null> {
  const db = await readDb();
  const drawing = db.drawings.find((item) => item.id === id);
  if (!drawing) return null;
  if (drawing.cells && drawing.cells.length === PIXEL_COUNT) return Buffer.from(renderGridPng(drawing.cells));
  const file = drawingFile(id);
  if (!fs.existsSync(file)) return null;
  return fs.readFileSync(file);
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

export async function devBan(userId: string) {
  await mutate((db) => {
    const user = db.users.find((item) => item.id === userId);
    if (!user) throw new GameError("No such player.", 404);
    user.banned = true;
    for (const drawing of db.drawings) {
      if (drawing.userId === userId && drawing.status === "pool") {
        drawing.status = "quarantined";
        drawing.reason = "Banned.";
      }
    }
  });
}

export async function getMuseum() {
  await syncClock();
  const db = await readDb();
  const current = currentDay(db);
  return db.days
    .filter((day) => day.number < current.number)
    .sort((a, b) => b.number - a.number)
    .flatMap((day) => {
      const best = bestDrawing(poolDrawings(db, day.id));
      if (!best) return [];
      return [{ dayNumber: day.number, word: day.word, drawingId: best.id, username: best.username }];
    });
}

function requireEditor(db: Database, userId: string) {
  if (db.settings.adminUserId !== userId) throw new GameError("Not the editor.", 403);
}

export async function getQueue(userId: string) {
  await syncClock();
  const db = await readDb();
  const user = db.users.find((item) => item.id === userId);
  if (!user) return null;
  const day = currentDay(db);
  return {
    isAdmin: db.settings.adminUserId === userId,
    canClaim: db.settings.adminUserId == null && mayEdit(user),
    today: day.word,
    seeded: poolDrawings(db, day.id).some((drawing) => drawing.seed),
    queue: db.queue.map((item) => ({
      id: item.id,
      word: item.word,
      hasCells: Boolean(item.cells && item.cells.length),
    })),
  };
}

/**
 * ADMIN_USERNAME names the one account that may edit the queue.
 * Without it, a non-guest account can claim the seat only outside production.
 */
function mayEdit(user: { username: string; usernameKey: string; isGuest: boolean }) {
  if (user.isGuest) return false;
  const named = process.env.ADMIN_USERNAME?.trim().toLowerCase();
  if (named) return user.usernameKey === named;
  return process.env.NODE_ENV !== "production";
}

export async function claimAdmin(userId: string) {
  return await mutate((db) => {
    if (db.settings.adminUserId && db.settings.adminUserId !== userId) {
      throw new GameError("Someone already edits the queue.", 403);
    }
    const user = db.users.find((item) => item.id === userId);
    if (!user) throw new GameError("Sign in again.", 401);
    if (!mayEdit(user)) throw new GameError("This account can't edit the queue.", 403);
    db.settings.adminUserId = userId;
    const day = currentDay(db);
    if (day.seedCells) placeSeed(db, day, day.seedCells);
    return true;
  });
}

export async function addToQueue(userId: string, rawWord: string, rawCells: unknown) {
  const word = rawWord.trim().toLowerCase();
  if (!/^[a-z]{3,16}$/.test(word)) throw new GameError("One word, 3 to 16 letters.");
  if (containsProfanity(word)) throw new GameError("Pick a family-friendly word.");
  const cells = rawCells == null ? null : sanitizeCells(rawCells);
  if (rawCells != null && !cells) throw new GameError("That grid is the wrong size.");
  if (cells && inkCount(cells) < 8) throw new GameError("Draw something first.");
  return await mutate((db) => {
    requireEditor(db, userId);
    if (db.queue.some((item) => item.word === word) || currentDay(db).word === word) {
      throw new GameError("That word is already lined up.");
    }
    const item: QueueItem = {
      id: crypto.randomUUID(),
      word,
      cells,
      createdAt: new Date().toISOString(),
    };
    db.queue.push(item);
    return item.id;
  });
}

export async function moveQueueItem(userId: string, id: string, dir: number) {
  await mutate((db) => {
    requireEditor(db, userId);
    const index = db.queue.findIndex((item) => item.id === id);
    const next = index + (dir < 0 ? -1 : 1);
    if (index < 0 || next < 0 || next >= db.queue.length) return;
    const [item] = db.queue.splice(index, 1);
    db.queue.splice(next, 0, item);
  });
}

export async function removeQueueItem(userId: string, id: string) {
  await mutate((db) => {
    requireEditor(db, userId);
    db.queue = db.queue.filter((item) => item.id !== id);
  });
}

export async function getArtist(username: string) {
  const name = username.trim();
  if (!/^[a-z0-9_-]{3,16}$/i.test(name)) return null;
  await syncClock();
  const db = await readDb();
  const user = db.users.find((item) => item.usernameKey === name.toLowerCase());
  if (!user || user.username === "Anonymous") return null;
  const current = currentDay(db);
  const drawings = db.drawings
    .filter((drawing) => drawing.userId === user.id && drawing.status === "pool")
    .flatMap((drawing) => {
      const day = db.days.find((item) => item.id === drawing.dayId);
      if (!day || day.number >= current.number) return [];
      const pool = poolDrawings(db, day.id);
      const seconds = drawing.correctTimeCount
        ? Math.round(drawing.correctTimeSumMs / drawing.correctTimeCount / 100) / 10
        : null;
      return [
        {
          id: drawing.id,
          word: day.word,
          dayNumber: day.number,
          percent: drawing.shownCount ? Math.round((100 * drawing.correctCount) / drawing.shownCount) : null,
          rank: dayRank(db, drawing),
          of: pool.length,
          seconds,
        },
      ];
    })
    .sort((a, b) => b.dayNumber - a.dayNumber);
  return { username: user.username, drawings };
}

export async function getSaw(number: number) {
  if (!Number.isInteger(number) || number < 1) return null;
  await syncClock();
  const db = await readDb();
  const current = currentDay(db);
  const day = db.days.find((item) => item.number === number);
  if (!day) return null;
  if (day.number >= current.number) return { ready: false as const, dayNumber: day.number };
  const pool = poolDrawings(db, day.id);
  const ordered: Drawing[] = rankOrder(pool.map(evidenceOf)).map((index: number) => pool[index]);
  return {
    ready: true as const,
    dayNumber: day.number,
    word: day.word,
    drawings: ordered.map((drawing) => ({
      id: drawing.id,
      username: drawing.username,
      correctCount: drawing.correctCount,
      shownCount: drawing.shownCount,
      misses: topMisses(db, drawing.id),
    })),
  };
}

export async function getModeration(userId: string) {
  await syncClock();
  const db = await readDb();
  if (db.settings.adminUserId !== userId) return null;
  const reports = db.reports
    .filter((report) => report.open)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .flatMap((report) => {
      const drawing = db.drawings.find((item) => item.id === report.drawingId);
      if (!drawing) return [];
      const day = db.days.find((item) => item.id === drawing.dayId);
      const reporter = db.users.find((item) => item.id === report.userId);
      return [
        {
          id: report.id,
          drawingId: drawing.id,
          artist: drawing.username,
          artistId: drawing.userId,
          reporter: reporter?.username ?? "Someone",
          word: day?.word ?? "",
          dayNumber: day?.number ?? 0,
        },
      ];
    });
  const banned = db.users
    .filter((user) => user.banned)
    .map((user) => ({ id: user.id, username: user.username }));
  return { reports, banned };
}

export async function dismissReport(editorId: string, reportId: string) {
  await mutate((db) => {
    requireEditor(db, editorId);
    const report = db.reports.find((item) => item.id === reportId);
    if (!report) throw new GameError("No such report.", 404);
    report.open = false;
  });
}

export async function holdDrawing(editorId: string, drawingId: string) {
  await mutate((db) => {
    requireEditor(db, editorId);
    const drawing = db.drawings.find((item) => item.id === drawingId);
    if (!drawing) throw new GameError("No such drawing.", 404);
    if (drawing.status === "pool") {
      drawing.status = "quarantined";
      drawing.reason = "Reported.";
    }
    for (const report of db.reports) {
      if (report.drawingId === drawingId) report.open = false;
    }
  });
}

export async function banPlayer(editorId: string, userId: string) {
  await mutate((db) => {
    requireEditor(db, editorId);
    if (userId === editorId) throw new GameError("That's you.", 400);
    const user = db.users.find((item) => item.id === userId);
    if (!user) throw new GameError("No such player.", 404);
    user.banned = true;
    for (const drawing of db.drawings) {
      if (drawing.userId === userId && drawing.status === "pool") {
        drawing.status = "quarantined";
        drawing.reason = "Banned.";
      }
    }
    for (const report of db.reports) {
      const drawing = db.drawings.find((item) => item.id === report.drawingId);
      if (drawing?.userId === userId) report.open = false;
    }
  });
}

export async function unbanPlayer(editorId: string, userId: string) {
  await mutate((db) => {
    requireEditor(db, editorId);
    const user = db.users.find((item) => item.id === userId);
    if (!user) throw new GameError("No such player.", 404);
    user.banned = false;
  });
}
