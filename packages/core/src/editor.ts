/**
 * Editing the game from outside it: the word queue, reports, bans, and test controls.
 *
 * Used only by apps/admin, which runs on the editor's own machine. Nothing here takes
 * a player id or touches anyone's plays, so editing never affects an account.
 */
import { containsProfanity, lcbScore } from "./rules/fairplay.mjs";
import { renderGridPng } from "./rules/grid.mjs";
import { inkCount, sanitizeCells } from "./rules/palette.mjs";
import { currentDay, dayById, startNextDay, syncClock, todayKey } from "./calendar";
import { GameError } from "./errors";
import { evidenceOf, poolDrawings } from "./scoring";
import { mutate, readDb, storeInfo, type Database } from "./store";

function cleanWord(raw: string) {
  const word = raw.trim().toLowerCase();
  if (!/^[a-z]{3,16}$/.test(word)) throw new GameError("One word, 3 to 16 letters.");
  if (containsProfanity(word)) throw new GameError("Pick a family-friendly word.");
  return word;
}

function cleanPicture(raw: unknown) {
  if (raw == null) return null;
  const cells = sanitizeCells(raw);
  if (!cells) throw new GameError("That grid is the wrong size.");
  if (inkCount(cells) < 8) throw new GameError("Draw something first.");
  return cells;
}

/** Test controls rewrite history, so they only run against the local file. */
function requireLocalStore() {
  if (storeInfo().kind !== "file") throw new GameError("Test controls only work on the local database.", 403);
}

function drawingRow(db: Database, id: string) {
  const drawing = db.drawings.find((item) => item.id === id);
  if (!drawing) return null;
  const day = dayById(db, drawing.dayId);
  const stats = evidenceOf(drawing);
  return {
    id: drawing.id,
    dayNumber: day?.number ?? 0,
    word: day?.word ?? "",
    username: drawing.username,
    userId: drawing.userId,
    house: drawing.house,
    status: drawing.status,
    reason: drawing.reason,
    correctCount: drawing.correctCount,
    shownCount: drawing.shownCount,
    ratingGood: drawing.ratingGood,
    ratingBad: drawing.ratingBad,
    score: Math.round(1000 * lcbScore(stats.k, stats.n)) / 1000,
    review: drawing.review,
    reports: db.reports.filter((report) => report.drawingId === drawing.id).length,
  };
}

export type EditorDrawing = NonNullable<ReturnType<typeof drawingRow>>;

export async function getOverview() {
  await syncClock();
  const db = await readDb();
  const day = currentDay(db);
  const drawings = db.drawings
    .filter((drawing) => drawing.dayId === day.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((drawing) => drawingRow(db, drawing.id)!);
  return {
    store: storeInfo(),
    today: {
      number: day.number,
      word: day.word,
      date: day.date,
      players: db.plays.filter((play) => play.dayId === day.id).length,
      poolCount: poolDrawings(db, day.id).length,
      drawings,
    },
    bypassReview: db.settings.bypassReview,
    queue: db.queue.map((item) => ({ id: item.id, word: item.word, hasPicture: Boolean(item.cells) })),
  };
}

export async function addToQueue(rawWord: string, rawCells: unknown) {
  const word = cleanWord(rawWord);
  const cells = cleanPicture(rawCells);
  return await mutate((db) => {
    if (db.queue.some((item) => item.word === word) || currentDay(db).word === word) {
      throw new GameError("That word is already lined up.");
    }
    const id = crypto.randomUUID();
    db.queue.push({ id, word, cells, createdAt: new Date().toISOString() });
    return id;
  });
}

export async function moveQueueItem(id: string, dir: number) {
  await mutate((db) => {
    const index = db.queue.findIndex((item) => item.id === id);
    const next = index + (dir < 0 ? -1 : 1);
    if (index < 0 || next < 0 || next >= db.queue.length) return;
    const [item] = db.queue.splice(index, 1);
    db.queue.splice(next, 0, item);
  });
}

export async function removeQueueItem(id: string) {
  await mutate((db) => {
    db.queue = db.queue.filter((item) => item.id !== id);
  });
}

export async function queuePng(id: string) {
  const db = await readDb();
  const item = db.queue.find((entry) => entry.id === id);
  return item?.cells ? Buffer.from(renderGridPng(item.cells)) : null;
}

/** Any drawing's image, held or not. The public site has its own access rules. */
export async function anyDrawingPng(id: string) {
  const db = await readDb();
  const drawing = db.drawings.find((item) => item.id === id);
  return drawing ? Buffer.from(renderGridPng(drawing.cells)) : null;
}

export async function getModeration() {
  const db = await readDb();
  const reports = db.reports
    .filter((report) => report.open)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .flatMap((report) => {
      const drawing = drawingRow(db, report.drawingId);
      if (!drawing) return [];
      const reporter = db.users.find((item) => item.id === report.userId);
      return [{ id: report.id, reporter: reporter?.username ?? "Someone", drawing }];
    });
  const held = db.drawings
    .filter((drawing) => drawing.status === "quarantined")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 40)
    .map((drawing) => drawingRow(db, drawing.id)!);
  const banned = db.users.filter((user) => user.banned).map((user) => ({ id: user.id, username: user.username }));
  return { reports, held, banned };
}

export async function dismissReport(reportId: string) {
  await mutate((db) => {
    const report = db.reports.find((item) => item.id === reportId);
    if (!report) throw new GameError("No such report.", 404);
    report.open = false;
  });
}

export async function holdDrawing(drawingId: string) {
  await mutate((db) => {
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

export async function releaseDrawing(drawingId: string) {
  await mutate((db) => {
    const drawing = db.drawings.find((item) => item.id === drawingId);
    if (!drawing) throw new GameError("No such drawing.", 404);
    const owner = drawing.userId ? db.users.find((user) => user.id === drawing.userId) : null;
    if (owner?.banned) throw new GameError("Unban the player first.", 409);
    drawing.status = "pool";
    drawing.reason = null;
  });
}

export async function banPlayer(userId: string) {
  await mutate((db) => {
    const user = db.users.find((item) => item.id === userId);
    if (!user) throw new GameError("No such player.", 404);
    user.banned = true;
    db.sessions = db.sessions.filter((session) => session.userId !== userId);
    for (const drawing of db.drawings) {
      if (drawing.userId !== userId) continue;
      if (drawing.status === "pool") {
        drawing.status = "quarantined";
        drawing.reason = "Banned.";
      }
      for (const report of db.reports) {
        if (report.drawingId === drawing.id) report.open = false;
      }
    }
  });
}

export async function unbanPlayer(userId: string) {
  await mutate((db) => {
    const user = db.users.find((item) => item.id === userId);
    if (!user) throw new GameError("No such player.", 404);
    user.banned = false;
  });
}

export async function testNewDay() {
  requireLocalStore();
  await mutate((db) => {
    startNextDay(db, todayKey());
  });
}

/** Wipes today's plays and player drawings. The house drawing stays. */
export async function testResetDay() {
  requireLocalStore();
  await mutate((db) => {
    const day = currentDay(db);
    const doomed = new Set(
      db.drawings.filter((drawing) => drawing.dayId === day.id && !drawing.house).map((drawing) => drawing.id),
    );
    db.drawings = db.drawings.filter((drawing) => !doomed.has(drawing.id));
    for (const drawing of db.drawings) {
      if (drawing.dayId !== day.id) continue;
      drawing.correctCount = 0;
      drawing.shownCount = 0;
      drawing.ratingGood = 0;
      drawing.ratingBad = 0;
      drawing.correctTimeSumMs = 0;
      drawing.correctTimeCount = 0;
    }
    db.plays = db.plays.filter((play) => play.dayId !== day.id);
    db.ratings = db.ratings.filter((rating) => rating.dayId !== day.id);
    db.reports = db.reports.filter((report) => !doomed.has(report.drawingId));
  });
}

export async function testSetWord(raw: string) {
  requireLocalStore();
  const word = cleanWord(raw);
  await mutate((db) => {
    const day = currentDay(db);
    if (db.plays.some((play) => play.dayId === day.id)) throw new GameError("Reset the day before changing the word.");
    day.word = word;
  });
}

export async function setBypassReview(on: boolean) {
  requireLocalStore();
  await mutate((db) => {
    db.settings.bypassReview = on;
  });
}
