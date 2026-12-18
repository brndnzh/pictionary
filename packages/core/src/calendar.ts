import { WORDS, wordForNumber } from "./rules/words.mjs";
import { GameError } from "./errors";
import { houseDrawing, mutate, readDb, type Database, type Day } from "./store";

/** Days turn over at midnight in Chicago. */
export function todayKey(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function currentDay(db: Database): Day {
  const day = db.days.find((item) => item.id === db.settings.currentDayId) ?? db.days[db.days.length - 1];
  if (!day) throw new GameError("The game has no day yet.", 500);
  return day;
}

export function dayById(db: Database, id: string) {
  return db.days.find((item) => item.id === id) ?? null;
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

/** Opens the next day from the front of the queue, with its opening picture if it has one. */
export function startNextDay(db: Database, date: string) {
  const number = Math.max(0, ...db.days.map((item) => item.number)) + 1;
  const queued = db.queue.shift() ?? null;
  const next: Day = {
    id: crypto.randomUUID(),
    number,
    word: queued?.word ?? fallbackWord(db, number),
    date,
    createdAt: new Date().toISOString(),
  };
  db.days.push(next);
  db.settings.currentDayId = next.id;
  if (queued?.cells) db.drawings.push(houseDrawing(next.id, queued.cells));
  return next;
}

export function openToday(db: Database) {
  const today = todayKey();
  const day = currentDay(db);
  if (!day.date) day.date = today;
  else if (day.date < today) startNextDay(db, today);
}

function clockStale(db: Database) {
  const day = currentDay(db);
  return !day.date || day.date < todayKey();
}

/** Rolls the day over if midnight has passed. Cheap when it hasn't. */
export async function syncClock() {
  const db = await readDb();
  if (!clockStale(db)) return;
  await mutate((live) => {
    if (clockStale(live)) openToday(live);
  });
}
