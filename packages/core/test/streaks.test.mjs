import assert from "node:assert/strict";
import test from "node:test";
import { streakCounts } from "../src/rules/streaks.mjs";

const row = (number, correct, first = false) => ({ number, correct, first });

test("a streak holds through yesterday if today is still open", () => {
  assert.deepEqual(streakCounts([row(1, true), row(2, true)], 3), { played: 2, correct: 2 });
});

test("missing yesterday ends both streaks", () => {
  assert.deepEqual(streakCounts([row(1, true)], 3), { played: 0, correct: 0 });
});

test("a miss keeps the played streak and ends the correct one", () => {
  assert.deepEqual(streakCounts([row(1, true), row(2, false), row(3, true)], 3), {
    played: 3,
    correct: 1,
  });
});

test("opening the day does not break a correct streak", () => {
  assert.deepEqual(streakCounts([row(1, true), row(2, false, true)], 2), { played: 2, correct: 1 });
});
