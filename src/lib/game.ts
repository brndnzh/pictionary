import fs from "fs";
import { gradeGuess, lcbScore, pickIndex, qualityScore, rankScore, winnerIndex } from "./fairplay.mjs";
import { containsProfanity } from "./fairplay.mjs";
import { wordForNumber } from "./words.mjs";
import { inkCount, PIXEL_COUNT, sanitizeCells } from "./palette.mjs";
import type { QueueItem } from "./store";
import { renderGridPng } from "./grid.mjs";
import { GameError } from "./auth";
import { reviewDrawing } from "./review-client";
import {
  mutate,
  readDb,
  removeDrawingArtifacts,
  writeDrawingFile,
  writeStrokesFile,
  readStrokesFile,
  drawingFile,
  type Day,
  type Database,
  type Drawing,
  type Play,
} from "./store";
import type { ClientPlay, GuessReason, HomeData, ResultView, Stroke } from "./types";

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
  const number = Math.max(0, ...db.days.map((item) => item.number)) + 1;
  const queued = db.queue.shift() ?? null;
  const next: Day = {
    id: crypto.randomUUID(),
    number,
    word: queued?.word ?? wordForNumber(number),
    date: today,
    seedCells: null,
    createdAt: new Date().toISOString(),
  };
  db.days.push(next);
  db.settings.currentDayId = next.id;
  if (queued?.cells) placeSeed(db, next, queued.cells);
}

function clockStale(db: Database) {
  const day = currentDay(db);
  if (!day.date || day.date < todayKey()) return true;
  return Boolean(day.seedCells && db.settings.adminUserId);
}

export function syncClock() {
  const db = readDb();
  if (!clockStale(db)) return;
  mutate((live) => {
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

export function getHome(userId: string | null): HomeData {
  syncClock();
  const db = readDb();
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

export function getBoard(userId: string | null) {
  syncClock();
  const db = readDb();
  const day = currentDay(db);
  const play = userId ? playFor(db, userId, day.id) : null;
  if (play?.phase !== "done") {
    return { unlocked: false as const, dayNumber: day.number };
  }
  const drawings = db.drawings
    .filter((drawing) => drawing.dayId === day.id && drawing.status === "pool")
    .map((drawing) => ({
      id: drawing.id,
      username: drawing.username,
      status: drawing.status,
      reason: drawing.reason,
      correctCount: drawing.correctCount,
      shownCount: drawing.shownCount,
      score: qualityScore(drawing.correctCount, drawing.shownCount),
      yours: drawing.userId === userId,
    }))
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "pool" ? -1 : 1;
      return b.score - a.score;
    });
  return { unlocked: true as const, dayNumber: day.number, word: day.word, drawings };
}

function dayRank(db: Database, drawing: Drawing) {
  const pool = poolDrawings(db, drawing.dayId);
  const ordered = [...pool].sort((a, b) => {
    const statsA = evidenceOf(a);
    const statsB = evidenceOf(b);
    return rankScore(statsB.k, statsB.n, statsB.speed) - rankScore(statsA.k, statsA.n, statsA.speed);
  });
  const place = ordered.findIndex((item) => item.id === drawing.id);
  return place < 0 ? null : place + 1;
}

export function getAccount(userId: string) {
  syncClock();
  const db = readDb();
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
    admin: db.settings.adminUserId === user.id,
    editorOpen: db.settings.adminUserId == null,
    drawings,
  };
}

export function drawingAccess(userId: string | null, drawingId: string): "ok" | "missing" | "denied" {
  const db = readDb();
  const drawing = db.drawings.find((item) => item.id === drawingId);
  if (!drawing) return "missing";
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

export function strokesFor(userId: string | null, drawingId: string, localDev: boolean) {
  if (!localDev && drawingAccess(userId, drawingId) !== "ok") return null;
  return readStrokesFile(drawingId);
}

export function absoluteDrawingPath(id: string) {
  return drawingFile(id);
}

export function startOrResume(userId: string): ClientPlay {
  return mutate((db) => {
    const user = db.users.find((item) => item.id === userId);
    if (!user) throw new GameError("Sign in again.", 401);
    if (user.banned) throw new GameError("This account is banned.", 403);
    openToday(db);
    const day = currentDay(db);
    let play = playFor(db, userId, day.id);
    if (!play) {
      const choices = poolDrawings(db, day.id).filter((drawing) => drawing.userId !== userId);
      const now = Date.now();
      play = {
        id: crypto.randomUUID(),
        dayId: day.id,
        userId,
        phase: choices.length === 0 ? "draw" : "guess",
        isFirst: choices.length === 0,
        shownDrawingId: null,
        guess: null,
        guessCorrect: null,
        guessReason: null,
        guessScored: false,
        startedAt: new Date(now).toISOString(),
        guessDeadline: null,
        drawDeadline: null,
        drawingId: null,
        finishedAt: null,
      };
      if (choices.length === 0) {
        play.drawDeadline = new Date(now + DRAW_MS).toISOString();
      } else {
        play.shownDrawingId = pickDrawing(choices).id;
        play.guessDeadline = new Date(now + GUESS_MS).toISOString();
      }
      db.plays.push(play);
    } else if (play && play.phase === "review") {
      const active = play;
      const saved = active.drawingId
        ? db.drawings.some((drawing) => drawing.id === active.drawingId)
        : false;
      const stuck =
        active.drawDeadline && Date.now() > new Date(active.drawDeadline).getTime() + 5 * 60_000;
      if (saved || stuck) {
        active.phase = "done";
        active.finishedAt = active.finishedAt ?? new Date().toISOString();
      }
    } else if (play) {
      expirePlay(db, play);
    }
    return viewPlay(db, play);
  });
}

export function submitGuess(userId: string, rawGuess: string): ClientPlay {
  const guess = rawGuess.slice(0, 80);
  return mutate((db) => {
    const day = currentDay(db);
    const play = playFor(db, userId, day.id);
    if (!play) throw new GameError("Start the game first.", 409);
    if (play.phase === "review") throw new GameError("Still checking the drawing.", 409);
    if (play.phase !== "guess") return viewPlay(db, play);
    const late = !play.guessDeadline || Date.now() > new Date(play.guessDeadline).getTime() + GRACE_MS;
    const graded = late
      ? { correct: false, reason: "late" as GuessReason }
      : (gradeGuess(guess, day.word) as { correct: boolean; reason: GuessReason });
    play.guess = guess.trim();
    play.guessCorrect = graded.correct;
    play.guessReason = graded.reason;
    const elapsed = graded.correct ? Date.now() - new Date(play.startedAt).getTime() : null;
    applyGuessScore(db, play, graded.correct, elapsed);
    play.phase = "draw";
    play.drawDeadline = new Date(Date.now() + DRAW_MS).toISOString();
    return viewPlay(db, play);
  });
}

function decodePng(dataUrl: string) {
  const match = /^data:image\/png;base64,([a-z0-9+/=\r\n]+)$/i.exec(dataUrl.trim());
  if (!match) throw new GameError("The drawing has to be a PNG.");
  const buffer = Buffer.from(match[1], "base64");
  if (buffer.length < 32 || buffer.length > 1_800_000) throw new GameError("That drawing file looks wrong.");
  if (buffer[0] !== 0x89 || buffer[1] !== 0x50) throw new GameError("That drawing file looks wrong.");
  return buffer;
}

export function sanitizeStrokes(input: unknown): Stroke[] {
  if (!Array.isArray(input)) return [];
  const strokes: Stroke[] = [];
  let points = 0;
  for (const item of input.slice(0, 500)) {
    if (!item || typeof item !== "object") continue;
    const record = item as Stroke;
    if (!["pencil", "pen", "brush", "eraser"].includes(record.tool)) continue;
    const color = typeof record.color === "string" && /^#[0-9a-f]{6}$/i.test(record.color) ? record.color : "#1c2430";
    const size = Number(record.size);
    const cleanPoints: Stroke["points"] = [];
    if (!Array.isArray(record.points)) continue;
    for (const point of record.points) {
      if (points > 6000) break;
      const x = Number(point?.x);
      const y = Number(point?.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      cleanPoints.push({ x: Math.max(0, Math.min(700, x)), y: Math.max(0, Math.min(700, y)) });
      points += 1;
    }
    if (cleanPoints.length === 0) continue;
    strokes.push({
      tool: record.tool,
      color,
      size: Number.isFinite(size) ? Math.max(1, Math.min(80, size)) : 4,
      points: cleanPoints,
    });
  }
  return strokes;
}

export async function submitDrawing(userId: string, rawCells: unknown): Promise<ClientPlay> {
  const cells = sanitizeCells(rawCells);
  if (!cells) throw new GameError("That grid is the wrong size.");
  const png = Buffer.from(renderGridPng(cells));
  const blank = inkCount(cells) < 8;
  const gate = mutate((db) => {
    const day = currentDay(db);
    const play = playFor(db, userId, day.id);
    const user = db.users.find((item) => item.id === userId);
    if (!play || !user) throw new GameError("Start the game first.", 409);
    if (play.phase === "done") return { already: true as const };
    if (play.phase === "review") throw new GameError("Still checking the drawing.", 409);
    if (play.phase !== "draw") throw new GameError("It isn't time to draw yet.", 409);
    const late = !play.drawDeadline || Date.now() > new Date(play.drawDeadline).getTime() + GRACE_MS;
    const drawingId = crypto.randomUUID();
    play.phase = "review";
    play.drawingId = drawingId;
    return {
      already: false as const,
      drawingId,
      late,
      word: day.word,
      username: user.username,
      dayId: day.id,
      bypass: db.settings.bypassReview,
    };
  });

  if (gate.already) {
    return mutate((db) => {
      const day = currentDay(db);
      const play = playFor(db, userId, day.id);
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

  return mutate((db) => {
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

export function registerOrClaim(
  currentUserId: string | null,
  username: string,
  passwordHash: string,
  display: string,
  key: string,
) {
  return mutate((db) => {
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

export function deleteUser(userId: string) {
  const drawingIds = mutate((db) => {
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

export function devSnapshot(userId: string | null) {
  const db = readDb();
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

export function devNewDay() {
  mutate((db) => {
    const number = Math.max(0, ...db.days.map((day) => day.number)) + 1;
    const day: Day = {
      id: crypto.randomUUID(),
      number,
      word: wordForNumber(number),
      date: todayKey(),
      seedCells: null,
      createdAt: new Date().toISOString(),
    };
    db.days.push(day);
    db.settings.currentDayId = day.id;
  });
}

export function devResetDay() {
  const ids = mutate((db) => {
    const day = currentDay(db);
    const doomed = db.drawings.filter((drawing) => drawing.dayId === day.id).map((drawing) => drawing.id);
    db.drawings = db.drawings.filter((drawing) => drawing.dayId !== day.id);
    db.plays = db.plays.filter((play) => play.dayId !== day.id);
    return doomed;
  });
  for (const id of ids) removeDrawingArtifacts(id);
}

export function devSetWord(word: string) {
  const clean = word.trim().toLowerCase();
  if (!/^[a-z]{3,16}$/.test(clean)) throw new GameError("Use one word, 3 to 16 letters.");
  if (containsProfanity(clean)) throw new GameError("Pick a family-friendly word.");
  mutate((db) => {
    const day = currentDay(db);
    const used =
      db.plays.some((play) => play.dayId === day.id) || db.drawings.some((drawing) => drawing.dayId === day.id);
    if (used) throw new GameError("Reset the day before changing the word.");
    day.word = clean;
  });
}

export function devSetBypass(on: boolean) {
  mutate((db) => {
    db.settings.bypassReview = on;
  });
}

export function devRelease(id: string) {
  mutate((db) => {
    const drawing = db.drawings.find((item) => item.id === id);
    if (!drawing) throw new GameError("No such drawing.", 404);
    drawing.status = "pool";
    drawing.reason = null;
  });
}

export function verifyLogin(usernameKey: string, password: string, verify: (password: string, hash: string) => boolean) {
  const db = readDb();
  const user = db.users.find((item) => item.usernameKey === usernameKey && item.passwordHash);
  if (!user?.passwordHash || !verify(password, user.passwordHash) || user.banned) return null;
  return user;
}

export function drawingPng(id: string): Buffer | null {
  const db = readDb();
  const drawing = db.drawings.find((item) => item.id === id);
  if (!drawing) return null;
  if (drawing.cells && drawing.cells.length === PIXEL_COUNT) return Buffer.from(renderGridPng(drawing.cells));
  const file = drawingFile(id);
  if (!fs.existsSync(file)) return null;
  return fs.readFileSync(file);
}

export function rateDrawing(userId: string, drawingId: string, good: boolean) {
  return mutate((db) => {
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

export function reportDrawing(userId: string, drawingId: string) {
  mutate((db) => {
    if (db.reports.some((report) => report.userId === userId && report.drawingId === drawingId)) return;
    if (!db.drawings.some((drawing) => drawing.id === drawingId)) throw new GameError("No such drawing.", 404);
    db.reports.push({
      id: crypto.randomUUID(),
      drawingId,
      userId,
      createdAt: new Date().toISOString(),
    });
  });
}

export function devBan(userId: string) {
  mutate((db) => {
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

export function getMuseum() {
  syncClock();
  const db = readDb();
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

export function getQueue(userId: string) {
  syncClock();
  const db = readDb();
  if (!db.users.some((user) => user.id === userId)) return null;
  const day = currentDay(db);
  return {
    isAdmin: db.settings.adminUserId === userId,
    editorOpen: db.settings.adminUserId == null,
    today: day.word,
    seeded: poolDrawings(db, day.id).some((drawing) => drawing.seed),
    queue: db.queue.map((item) => ({
      id: item.id,
      word: item.word,
      hasCells: Boolean(item.cells && item.cells.length),
    })),
  };
}

export function claimAdmin(userId: string) {
  return mutate((db) => {
    if (db.settings.adminUserId && db.settings.adminUserId !== userId) {
      throw new GameError("Someone already edits the queue.", 403);
    }
    if (!db.users.some((user) => user.id === userId)) throw new GameError("Sign in again.", 401);
    db.settings.adminUserId = userId;
    const day = currentDay(db);
    if (day.seedCells) placeSeed(db, day, day.seedCells);
    return true;
  });
}

export function addToQueue(userId: string, rawWord: string, rawCells: unknown) {
  const word = rawWord.trim().toLowerCase();
  if (!/^[a-z]{3,16}$/.test(word)) throw new GameError("One word, 3 to 16 letters.");
  if (containsProfanity(word)) throw new GameError("Pick a family-friendly word.");
  const cells = rawCells == null ? null : sanitizeCells(rawCells);
  if (rawCells != null && !cells) throw new GameError("That grid is the wrong size.");
  if (cells && inkCount(cells) < 8) throw new GameError("Draw something first.");
  return mutate((db) => {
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

export function moveQueueItem(userId: string, id: string, dir: number) {
  mutate((db) => {
    requireEditor(db, userId);
    const index = db.queue.findIndex((item) => item.id === id);
    const next = index + (dir < 0 ? -1 : 1);
    if (index < 0 || next < 0 || next >= db.queue.length) return;
    const [item] = db.queue.splice(index, 1);
    db.queue.splice(next, 0, item);
  });
}

export function removeQueueItem(userId: string, id: string) {
  mutate((db) => {
    requireEditor(db, userId);
    db.queue = db.queue.filter((item) => item.id !== id);
  });
}
