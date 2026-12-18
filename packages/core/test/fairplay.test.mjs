import assert from "node:assert/strict";
import test from "node:test";
import {
  containsProfanity,
  gradeGuess,
  lcbScore,
  rankOrder,
  rankScore,
  mentionsTarget,
  pickIndex,
  qualityScore,
  selectionWeights,
  tokensOf,
  weightedIndex,
  winnerIndex,
} from "../src/rules/fairplay.mjs";
import { aliasesFor, WORDS } from "../src/rules/words.mjs";

test("balloon accepts the thing and a short real name", () => {
  assert.deepEqual(gradeGuess("balloon", "balloon"), { correct: true, reason: "exact" });
  assert.deepEqual(gradeGuess("Balloon!", "balloon"), { correct: true, reason: "exact" });
  assert.deepEqual(gradeGuess("balloons", "balloon"), { correct: true, reason: "plural" });
  assert.deepEqual(gradeGuess("hot air balloon", "balloon"), { correct: true, reason: "contained" });
  assert.deepEqual(gradeGuess("the balloon", "balloon"), { correct: true, reason: "contained" });
  assert.deepEqual(gradeGuess("big red balloon", "balloon"), { correct: true, reason: "contained" });
  assert.deepEqual(gradeGuess("baloon", "balloon"), { correct: true, reason: "typo" });
  assert.deepEqual(gradeGuess("hot air baloon", "balloon"), { correct: true, reason: "contained" });
  assert.deepEqual(gradeGuess("b a l l o o n", "balloon"), { correct: true, reason: "exact" });
});

test("balloon rejects lists, dumps, and unrelated words", () => {
  assert.equal(gradeGuess("", "balloon").correct, false);
  assert.equal(gradeGuess("   ", "balloon").reason, "empty");
  assert.equal(gradeGuess("ball", "balloon").reason, "mismatch");
  assert.equal(gradeGuess("balloonanimal", "balloon").reason, "mismatch");
  assert.equal(gradeGuess("cat", "balloon").reason, "mismatch");
  assert.equal(gradeGuess("cat, dog, balloon", "balloon").reason, "multiple");
  assert.equal(gradeGuess("cat or balloon", "balloon").reason, "multiple");
  assert.equal(gradeGuess("cat and balloon", "balloon").reason, "multiple");
  assert.equal(gradeGuess("big red shiny balloon", "balloon").reason, "too_many_words");
  assert.equal(gradeGuess("cat dog bird balloon", "balloon").reason, "too_many_words");
  assert.equal(
    gradeGuess("a bunch of balloon words today", "balloon").reason,
    "too_many_words",
  );
  assert.equal(gradeGuess("fucking balloon", "balloon").reason, "profanity");
  assert.equal(gradeGuess("f u c k", "balloon").reason, "profanity");
});

test("short words do not fuzzy-match their neighbors", () => {
  assert.equal(gradeGuess("car", "cat").reason, "mismatch");
  assert.equal(gradeGuess("cats", "cat").reason, "plural");
  assert.equal(gradeGuess("cat", "cat").reason, "exact");
});

test("a different real word is not a typo", () => {
  assert.equal(gradeGuess("lovely", "lonely").correct, false);
  assert.equal(gradeGuess("bride", "pride").correct, false);
  assert.equal(gradeGuess("belting", "melting").correct, false);
  assert.equal(gradeGuess("learning", "yearning").correct, false);
  assert.equal(gradeGuess("meltng", "melting").correct, true);
  assert.equal(gradeGuess("nostalga", "nostalgia").correct, true);
});

test("an untested drawing never outranks a tested one", () => {
  const order = rankOrder([
    { k: 0, n: 0 },
    { k: 0, n: 1 },
    { k: 5, n: 6 },
  ]);
  assert.deepEqual(order, [2, 1, 0]);
});

test("aliases and their plurals count", () => {
  assert.equal(gradeGuess("bike", "bicycle").correct, true);
  assert.equal(gradeGuess("bikes", "bicycle").correct, true);
  assert.equal(gradeGuess("red bike", "bicycle").reason, "contained");
  assert.equal(gradeGuess("fridge", "refrigerator").correct, true);
  assert.equal(gradeGuess("tv", "television").correct, true);
});

test("late spam and profanity stay out of names", () => {
  assert.equal(containsProfanity("class"), false);
  assert.equal(containsProfanity("compass"), false);
  assert.equal(containsProfanity("a nice balloon"), false);
  assert.equal(containsProfanity("sh1t"), true);
  assert.equal(mentionsTarget("I drew a balloon today", "balloon"), true);
  assert.equal(mentionsTarget("kxq wqm", "balloon"), false);
  assert.deepEqual(tokensOf("b a l l o o n"), ["balloon"]);
  assert.deepEqual(tokensOf("hot air balloon"), ["hot", "air", "balloon"]);
});

test("word list is unique, drawable, and family-friendly", () => {
  const seen = new Set();
  assert.ok(WORDS.length >= 80);
  for (const word of WORDS) {
    assert.match(word, /^[a-z]{3,16}$/);
    assert.equal(seen.has(word), false);
    seen.add(word);
    assert.equal(containsProfanity(word), false);
    assert.equal(gradeGuess(word, word).correct, true);
    for (const alias of aliasesFor(word)) {
      assert.equal(containsProfanity(alias), false);
      assert.equal(gradeGuess(alias, word).correct, true);
    }
  }
});

test("quality starts at one half and moves with evidence", () => {
  assert.equal(qualityScore(0, 0), 0.5);
  assert.ok(qualityScore(1, 1) > 0.5);
  assert.ok(qualityScore(0, 1) < 0.5);
  assert.ok(qualityScore(8, 10) > qualityScore(1, 1));
});

test("a proven drawing outranks one lucky hit", () => {
  assert.ok(lcbScore(8, 10) > lcbScore(1, 1));
  const drawings = [
    { k: 1, n: 1 },
    { k: 8, n: 10 },
    { k: 0, n: 0 },
  ];
  assert.equal(winnerIndex(drawings), 1);
});

test("a faster drawing wins when the hit rate is tied", () => {
  const slow = rankScore(6, 10, 0);
  const fast = rankScore(6, 10, 1);
  assert.ok(fast > slow);
  assert.equal(
    winnerIndex([
      { k: 6, n: 10, speed: 0 },
      { k: 6, n: 10, speed: 1 },
    ]),
    1,
  );
});

test("new drawings are shown until the ladder fills", () => {
  const drawings = [
    { k: 0, n: 0 },
    { k: 0, n: 0 },
  ];
  assert.equal(pickIndex(drawings, () => 0.99), 0);
});

test("selection favors the better drawing without making it certain", () => {
  const weights = selectionWeights([0.9, 0.2]);
  assert.ok(Math.abs(weights[0] + weights[1] - 1) < 1e-9);
  assert.ok(weights[0] > weights[1]);
  assert.ok(weights[0] < 0.95);
  assert.ok(weights[1] >= 0.14);
  assert.deepEqual(selectionWeights([0.4]), [1]);
  assert.equal(weightedIndex([0.25, 0.75], 0.1), 0);
  assert.equal(weightedIndex([0.25, 0.75], 0.5), 1);
});
