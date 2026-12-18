import type { GuessReason, ReviewDebug } from "../types";

/** Byline on opening pictures from the editor queue. Not an account. */
export const HOUSE_BYLINE = "pictionary.io";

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
  /** Chicago calendar date the day was opened, or null before anyone has visited. */
  date: string | null;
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
  /** null for a house drawing. A player has at most one drawing per day. */
  userId: string | null;
  username: string;
  house: boolean;
  createdAt: string;
  status: "pool" | "quarantined";
  reason: string | null;
  correctCount: number;
  shownCount: number;
  ratingGood: number;
  ratingBad: number;
  correctTimeSumMs: number;
  correctTimeCount: number;
  cells: number[];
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
};

export type Database = {
  version: 2;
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

export function makeDrawing(
  fields: Pick<Drawing, "dayId" | "userId" | "username" | "cells"> &
    Partial<Pick<Drawing, "id" | "house" | "status" | "reason" | "review">>,
): Drawing {
  return {
    id: fields.id ?? crypto.randomUUID(),
    dayId: fields.dayId,
    userId: fields.userId,
    username: fields.username,
    house: fields.house ?? false,
    createdAt: new Date().toISOString(),
    status: fields.status ?? "pool",
    reason: fields.reason ?? null,
    correctCount: 0,
    shownCount: 0,
    ratingGood: 0,
    ratingBad: 0,
    correctTimeSumMs: 0,
    correctTimeCount: 0,
    cells: fields.cells,
    review: fields.review ?? null,
  };
}

export function houseDrawing(dayId: string, cells: number[]): Drawing {
  return makeDrawing({ dayId, userId: null, username: HOUSE_BYLINE, house: true, cells });
}
