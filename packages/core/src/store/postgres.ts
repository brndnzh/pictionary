import { Pool, type PoolClient } from "pg";
import type { Database, Day, Drawing, Play, QueueItem, Rating, Report, Session, User } from "./schema";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  username text NOT NULL,
  username_key text NOT NULL UNIQUE,
  password_hash text,
  is_guest boolean NOT NULL,
  banned boolean NOT NULL,
  created_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  created_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS days (
  id text PRIMARY KEY,
  number integer NOT NULL UNIQUE,
  word text NOT NULL,
  date text,
  created_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS drawings (
  id text PRIMARY KEY,
  day_id text NOT NULL,
  user_id text,
  username text NOT NULL,
  house boolean NOT NULL DEFAULT false,
  created_at text NOT NULL,
  status text NOT NULL,
  reason text,
  correct_count integer NOT NULL,
  shown_count integer NOT NULL,
  rating_good integer NOT NULL,
  rating_bad integer NOT NULL,
  correct_time_sum_ms bigint NOT NULL,
  correct_time_count integer NOT NULL,
  cells jsonb,
  review jsonb
);
CREATE TABLE IF NOT EXISTS plays (
  id text PRIMARY KEY,
  day_id text NOT NULL,
  user_id text NOT NULL,
  phase text NOT NULL,
  is_first boolean NOT NULL,
  shown_drawing_id text,
  guess text,
  guess_correct boolean,
  guess_reason text,
  guess_scored boolean NOT NULL,
  guess_ms integer,
  started_at text NOT NULL,
  guess_deadline text,
  draw_deadline text,
  drawing_id text,
  finished_at text,
  UNIQUE (user_id, day_id)
);
CREATE TABLE IF NOT EXISTS ratings (
  id text PRIMARY KEY,
  day_id text NOT NULL,
  drawing_id text NOT NULL,
  user_id text NOT NULL,
  good boolean NOT NULL,
  counted boolean NOT NULL,
  created_at text NOT NULL,
  UNIQUE (user_id, drawing_id)
);
CREATE TABLE IF NOT EXISTS reports (
  id text PRIMARY KEY,
  drawing_id text NOT NULL,
  user_id text NOT NULL,
  created_at text NOT NULL,
  open boolean NOT NULL,
  UNIQUE (user_id, drawing_id)
);
CREATE TABLE IF NOT EXISTS queue_items (
  id text PRIMARY KEY,
  position integer NOT NULL,
  word text NOT NULL,
  cells jsonb,
  created_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  id integer PRIMARY KEY,
  current_day_id text NOT NULL,
  bypass_review boolean NOT NULL
);

-- Version 1 tied queued pictures to the editor's account.
ALTER TABLE drawings ADD COLUMN IF NOT EXISTS house boolean NOT NULL DEFAULT false;
ALTER TABLE drawings ALTER COLUMN user_id DROP NOT NULL;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'drawings' AND column_name = 'seed') THEN
    UPDATE drawings SET house = true, user_id = NULL, username = 'pictionary.io' WHERE seed;
    ALTER TABLE drawings DROP COLUMN seed;
  END IF;
END $$;
ALTER TABLE days DROP COLUMN IF EXISTS seed_cells;
ALTER TABLE settings DROP COLUMN IF EXISTS admin_user_id;

-- One drawing per player per day. House drawings have no player, and NULLs never collide.
CREATE UNIQUE INDEX IF NOT EXISTS drawings_one_per_player ON drawings (user_id, day_id);
`;

const globalPool = globalThis as unknown as { pictionaryPool?: Pool };
let schemaReady: Promise<void> | null = null;

function getPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  if (!globalPool.pictionaryPool) {
    const local = /localhost|127\.0\.0\.1/.test(url);
    globalPool.pictionaryPool = new Pool({
      connectionString: url,
      max: 3,
      ssl: local ? undefined : { rejectUnauthorized: false },
    });
  }
  return globalPool.pictionaryPool;
}

async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      const client = await getPool().connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(39221)");
        await client.query(SCHEMA);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  await schemaReady;
}

async function withLock<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(39221)");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

function json(value: unknown): string | null {
  if (value == null) return null;
  return JSON.stringify(value);
}

async function load(client: PoolClient): Promise<Database | null> {
  const settings = await client.query("SELECT current_day_id, bypass_review FROM settings WHERE id = 1");
  if (settings.rowCount === 0) return null;
  const row = settings.rows[0] as { current_day_id: string; bypass_review: boolean };
  const [users, sessions, days, drawings, plays, ratings, reports, queue] = await Promise.all([
    client.query("SELECT * FROM users"),
    client.query("SELECT * FROM sessions"),
    client.query("SELECT * FROM days ORDER BY number"),
    client.query("SELECT * FROM drawings"),
    client.query("SELECT * FROM plays"),
    client.query("SELECT * FROM ratings"),
    client.query("SELECT * FROM reports"),
    client.query("SELECT * FROM queue_items ORDER BY position"),
  ]);
  return {
    version: 2,
    users: users.rows.map(
      (item): User => ({
        id: item.id,
        username: item.username,
        usernameKey: item.username_key,
        passwordHash: item.password_hash,
        isGuest: item.is_guest,
        banned: item.banned,
        createdAt: item.created_at,
      }),
    ),
    sessions: sessions.rows.map(
      (item): Session => ({
        id: item.id,
        userId: item.user_id,
        tokenHash: item.token_hash,
        createdAt: item.created_at,
      }),
    ),
    days: days.rows.map(
      (item): Day => ({
        id: item.id,
        number: item.number,
        word: item.word,
        date: item.date,
        createdAt: item.created_at,
      }),
    ),
    drawings: drawings.rows.map(
      (item): Drawing => ({
        id: item.id,
        dayId: item.day_id,
        userId: item.user_id,
        username: item.username,
        house: item.house,
        createdAt: item.created_at,
        status: item.status,
        reason: item.reason,
        correctCount: Number(item.correct_count),
        shownCount: Number(item.shown_count),
        ratingGood: Number(item.rating_good),
        ratingBad: Number(item.rating_bad),
        correctTimeSumMs: Number(item.correct_time_sum_ms),
        correctTimeCount: Number(item.correct_time_count),
        cells: item.cells ?? [],
        review: item.review,
      }),
    ),
    plays: plays.rows.map(
      (item): Play => ({
        id: item.id,
        dayId: item.day_id,
        userId: item.user_id,
        phase: item.phase,
        isFirst: item.is_first,
        shownDrawingId: item.shown_drawing_id,
        guess: item.guess,
        guessCorrect: item.guess_correct,
        guessReason: item.guess_reason,
        guessScored: item.guess_scored,
        guessMs: item.guess_ms == null ? null : Number(item.guess_ms),
        startedAt: item.started_at,
        guessDeadline: item.guess_deadline,
        drawDeadline: item.draw_deadline,
        drawingId: item.drawing_id,
        finishedAt: item.finished_at,
      }),
    ),
    ratings: ratings.rows.map(
      (item): Rating => ({
        id: item.id,
        dayId: item.day_id,
        drawingId: item.drawing_id,
        userId: item.user_id,
        good: item.good,
        counted: item.counted,
        createdAt: item.created_at,
      }),
    ),
    reports: reports.rows.map(
      (item): Report => ({
        id: item.id,
        drawingId: item.drawing_id,
        userId: item.user_id,
        createdAt: item.created_at,
        open: item.open,
      }),
    ),
    queue: queue.rows.map(
      (item): QueueItem => ({
        id: item.id,
        word: item.word,
        cells: item.cells,
        createdAt: item.created_at,
      }),
    ),
    settings: {
      currentDayId: row.current_day_id,
      bypassReview: row.bypass_review,
    },
  };
}

async function insertRows(client: PoolClient, sql: string, rows: unknown[][]) {
  for (const values of rows) await client.query(sql, values);
}

async function replace(client: PoolClient, db: Database) {
  await client.query(
    "DELETE FROM ratings; DELETE FROM reports; DELETE FROM plays; DELETE FROM drawings; DELETE FROM sessions; DELETE FROM queue_items; DELETE FROM days; DELETE FROM users; DELETE FROM settings;",
  );
  await insertRows(
    client,
    `INSERT INTO users (id, username, username_key, password_hash, is_guest, banned, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    db.users.map((user) => [
      user.id,
      user.username,
      user.usernameKey,
      user.passwordHash,
      user.isGuest,
      user.banned,
      user.createdAt,
    ]),
  );
  await insertRows(
    client,
    `INSERT INTO sessions (id, user_id, token_hash, created_at) VALUES ($1, $2, $3, $4)`,
    db.sessions.map((session) => [session.id, session.userId, session.tokenHash, session.createdAt]),
  );
  await insertRows(
    client,
    `INSERT INTO days (id, number, word, date, created_at) VALUES ($1, $2, $3, $4, $5)`,
    db.days.map((day) => [day.id, day.number, day.word, day.date, day.createdAt]),
  );
  await insertRows(
    client,
    `INSERT INTO drawings (
      id, day_id, user_id, username, house, created_at, status, reason, correct_count, shown_count,
      rating_good, rating_bad, correct_time_sum_ms, correct_time_count, cells, review
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16::jsonb)`,
    db.drawings.map((drawing) => [
      drawing.id,
      drawing.dayId,
      drawing.userId,
      drawing.username,
      drawing.house,
      drawing.createdAt,
      drawing.status,
      drawing.reason,
      drawing.correctCount,
      drawing.shownCount,
      drawing.ratingGood,
      drawing.ratingBad,
      drawing.correctTimeSumMs,
      drawing.correctTimeCount,
      json(drawing.cells),
      json(drawing.review),
    ]),
  );
  await insertRows(
    client,
    `INSERT INTO plays (
      id, day_id, user_id, phase, is_first, shown_drawing_id, guess, guess_correct, guess_reason,
      guess_scored, guess_ms, started_at, guess_deadline, draw_deadline, drawing_id, finished_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
    db.plays.map((play) => [
      play.id,
      play.dayId,
      play.userId,
      play.phase,
      play.isFirst,
      play.shownDrawingId,
      play.guess,
      play.guessCorrect,
      play.guessReason,
      play.guessScored,
      play.guessMs,
      play.startedAt,
      play.guessDeadline,
      play.drawDeadline,
      play.drawingId,
      play.finishedAt,
    ]),
  );
  await insertRows(
    client,
    `INSERT INTO ratings (id, day_id, drawing_id, user_id, good, counted, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    db.ratings.map((rating) => [
      rating.id,
      rating.dayId,
      rating.drawingId,
      rating.userId,
      rating.good,
      rating.counted,
      rating.createdAt,
    ]),
  );
  await insertRows(
    client,
    `INSERT INTO reports (id, drawing_id, user_id, created_at, open) VALUES ($1,$2,$3,$4,$5)`,
    db.reports.map((report) => [report.id, report.drawingId, report.userId, report.createdAt, report.open]),
  );
  await insertRows(
    client,
    `INSERT INTO queue_items (id, position, word, cells, created_at) VALUES ($1,$2,$3,$4::jsonb,$5)`,
    db.queue.map((item, index) => [item.id, index, item.word, json(item.cells), item.createdAt]),
  );
  await client.query(`INSERT INTO settings (id, current_day_id, bypass_review) VALUES (1, $1, $2)`, [
    db.settings.currentDayId,
    db.settings.bypassReview,
  ]);
}

export async function readPostgres(seed: () => Database): Promise<Database> {
  return withLock(async (client) => {
    const existing = await load(client);
    if (existing) return existing;
    const fresh = seed();
    await replace(client, fresh);
    return fresh;
  });
}

export async function mutatePostgres<T>(seed: () => Database, fn: (db: Database) => T): Promise<T> {
  return withLock(async (client) => {
    const db = (await load(client)) ?? seed();
    const result = fn(db);
    await replace(client, db);
    return result;
  });
}

/** Overwrites everything in Postgres with a snapshot. Used by scripts/import-json.ts. */
export async function importSnapshot(db: Database) {
  await withLock(async (client) => {
    await replace(client, db);
  });
}
