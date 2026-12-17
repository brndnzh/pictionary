import { aliasesFor, WORDS } from "./words.mjs";

/**
 * A new drawing starts here: 2 imaginary correct guesses out of 4.
 * One lucky recognition cannot outrank a drawing people keep naming.
 */
export const PRIOR_CORRECT = 2;
export const PRIOR_TOTAL = 4;

const FILLERS = new Set(["a", "an", "the", "of", "some", "my", "this", "that"]);

const PROFANITY = new Set([
  "fuck",
  "fucking",
  "fucker",
  "fucked",
  "motherfucker",
  "shit",
  "shitty",
  "bullshit",
  "bitch",
  "bastard",
  "asshole",
  "ass",
  "dick",
  "cock",
  "cunt",
  "pussy",
  "whore",
  "slut",
  "piss",
  "nigger",
  "nigga",
  "faggot",
  "fag",
  "retard",
  "spic",
  "kike",
  "chink",
  "dyke",
  "tranny",
]);

const PROFANITY_PATTERNS = [
  /^f+u+c+k(?:er|ers|ed|ing)?$/,
  /^f+u+q$/,
  /^f+u+k$/,
  /^f+ck$/,
  /^ph+u+c+k(?:er|ing)?$/,
  /^sh+i+t+(?:ty|ter|ting|head)?$/,
  /^b+i+t+c+h(?:es|y)?$/,
  /^a+s+s+h+o+l+e+s?$/,
  /^c+u+n+t+s?$/,
  /^d+i+c+k+s?$/,
  /^p+u+s+s+y+s?$/,
  /^c+o+c+k+s?$/,
  /^n+i+g+g+(?:er|a)s?$/,
  /^f+a+g+(?:ot|got)s?$/,
];

export function normalizeText(input) {
  return String(input ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/\$/g, "s")
    .replace(/@/g, "a")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Join "b a l l o o n" into "balloon" without gluing real words together. */
export function tokensOf(input) {
  const raw = normalizeText(input).split(" ").filter(Boolean);
  const tokens = [];
  let letters = "";
  for (const token of raw) {
    if (token.length === 1) {
      letters += token;
    } else {
      if (letters) {
        tokens.push(letters);
        letters = "";
      }
      tokens.push(token);
    }
  }
  if (letters) tokens.push(letters);
  return tokens;
}

function isBadToken(token) {
  if (PROFANITY.has(token)) return true;
  if (token.endsWith("s") && PROFANITY.has(token.slice(0, -1))) return true;
  return PROFANITY_PATTERNS.some((pattern) => pattern.test(token));
}

export function containsProfanity(input) {
  return tokensOf(input).some(isBadToken);
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const gap = Math.abs(a.length - b.length);
  if (gap > 3) return gap;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      next[j] = Math.min(next[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost);
    }
    previous = next;
  }
  return previous[b.length];
}

function isSimplePlural(token, target) {
  return token === `${target}s` || token === `${target}es` || target === `${token}s`;
}

/** Short words have too many real neighbors (lonely/lovely, pride/bride) to forgive a slip. */
function typoAllowance(target) {
  if (target.length <= 6) return 0;
  if (target.length >= 10) return 2;
  return 1;
}

function isTypo(token, target) {
  const allowed = typoAllowance(target);
  if (allowed === 0) return false;
  const base = token.endsWith("s") && token.length > target.length ? token.slice(0, -1) : token;
  if (base === target) return false;
  if (base[0] !== target[0]) return false;
  return levenshtein(base, target) <= allowed;
}

/**
 * exact | plural | typo | alias | null
 * Alias hits are reported as alias so a phrase can still be "contained".
 */
export function matchToken(token, word) {
  const targets = [word, ...aliasesFor(word)];
  for (const target of targets) {
    if (token === target) return token === word ? "exact" : "alias";
    if (isSimplePlural(token, target)) return "plural";
    if (isTypo(token, target)) return "typo";
  }
  return null;
}

export function mentionsTarget(text, word) {
  return tokensOf(text).some((token) => matchToken(token, word));
}

export function gradeGuess(guess, word) {
  const trimmed = String(guess ?? "").trim();
  if (!trimmed) return { correct: false, reason: "empty" };
  if (trimmed.length > 60) return { correct: false, reason: "too_long" };
  const withoutTrailing = trimmed.replace(/[\s.!?]+$/g, "");
  if (/[,/|;]/.test(withoutTrailing)) return { correct: false, reason: "multiple" };

  const tokens = tokensOf(trimmed);
  if (tokens.length === 0) return { correct: false, reason: "empty" };
  if (tokens.some((token) => token.length > 24)) return { correct: false, reason: "too_long" };
  if (containsProfanity(trimmed)) return { correct: false, reason: "profanity" };
  if (tokens.length > 4) return { correct: false, reason: "too_many_words" };
  if (tokens.includes("and") || tokens.includes("or")) {
    return { correct: false, reason: "multiple" };
  }

  const hits = tokens.map((token) => matchToken(token, word));
  if (!hits.some(Boolean)) return { correct: false, reason: "mismatch" };

  const extras = tokens.filter((token, index) => !hits[index] && !FILLERS.has(token));
  if (extras.length > 2) return { correct: false, reason: "too_many_words" };

  if (tokens.length === 1) {
    const kind = hits[0] === "alias" ? "exact" : hits[0];
    return { correct: true, reason: kind };
  }
  return { correct: true, reason: "contained" };
}

export function qualityScore(correctCount, shownCount) {
  return (PRIOR_CORRECT + correctCount) / (PRIOR_TOTAL + shownCount);
}

/**
 * Better drawings are picked more often.
 * A quarter of the chance stays even, so the leader is never the only drawing.
 */
export function selectionWeights(scores) {
  if (scores.length === 0) return [];
  if (scores.length === 1) return [1];
  const raw = scores.map((score) => Math.pow(Math.max(score, 0.02), 1.5));
  const sum = raw.reduce((total, weight) => total + weight, 0);
  const share = 1 / scores.length;
  return raw.map((weight) => 0.72 * (weight / sum) + 0.28 * share);
}

export function weightedIndex(weights, rand) {
  const roll = Math.min(Math.max(rand, 0), 0.999999999);
  let cursor = 0;
  for (let index = 0; index < weights.length; index += 1) {
    cursor += weights[index];
    if (roll < cursor) return index;
  }
  return weights.length - 1;
}

/** One-sided 80% Wilson bound. Used on (prior + counts), not the raw rate. */
function wilsonBound(k, n, upper) {
  if (n <= 0) return upper ? 1 : 0;
  const z = 1.28155;
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = p + z2 / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  return (centre + (upper ? margin : -margin)) / denom;
}

export function lcbScore(correct, shown) {
  return wilsonBound(PRIOR_CORRECT + correct, PRIOR_TOTAL + shown, false);
}

export function ucbScore(correct, shown) {
  return wilsonBound(PRIOR_CORRECT + correct, PRIOR_TOTAL + shown, true);
}

/** 1 is an instant correct guess. 0 used the whole half minute. Missing times sit in the middle. */
export function paceOf(speed) {
  const value = typeof speed === "number" ? speed : 0.5;
  return 0.7 + 0.3 * Math.min(1, Math.max(0, value));
}

export function rankScore(correct, shown, speed) {
  return lcbScore(correct, shown) * paceOf(speed);
}

function gammaSample(rand, shape) {
  if (shape < 1) return gammaSample(rand, shape + 1) * rand() ** (1 / shape);
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x;
    let v;
    do {
      const u = rand() || 1e-12;
      const w = rand();
      x = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rand();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

function thompson(rand, correct, shown) {
  const a = gammaSample(rand, PRIOR_CORRECT + correct);
  const b = gammaSample(rand, PRIOR_TOTAL - PRIOR_CORRECT + (shown - correct));
  return a / (a + b);
}

export const LADDER_SIZE = 8;

/**
 * Most guesses stay on a ladder of 8.
 * 22% go to a drawing nobody has judged yet, so a new one can break in.
 * 12% of ladder picks are uniform, so the leader is not a lock.
 */
export function pickIndex(drawings, rand) {
  if (drawings.length === 0) return 0;
  const seen = [];
  const unseen = [];
  drawings.forEach((drawing, index) => {
    if (drawing.n > 0) seen.push(index);
    else unseen.push(index);
  });
  if (seen.length < LADDER_SIZE && unseen.length) return unseen[0];
  if (seen.length >= LADDER_SIZE && unseen.length && rand() < 0.22) {
    return unseen[Math.floor(rand() * unseen.length)];
  }
  const ladder = [...seen]
    .sort(
      (a, b) =>
        ucbScore(drawings[b].k, drawings[b].n) * paceOf(drawings[b].speed) -
        ucbScore(drawings[a].k, drawings[a].n) * paceOf(drawings[a].speed),
    )
    .slice(0, LADDER_SIZE);
  if (ladder.length === 0) return unseen[0] ?? 0;
  if (rand() < 0.12) return ladder[Math.floor(rand() * ladder.length)];
  let best = -1;
  let pick = ladder[0];
  for (const index of ladder) {
    const sample = thompson(rand, drawings[index].k, drawings[index].n);
    if (sample > best) {
      best = sample;
      pick = index;
    }
  }
  return pick;
}

function tierOf(drawing) {
  if (drawing.n >= 3) return 2;
  if (drawing.n >= 1) return 1;
  return 0;
}

/**
 * Indexes from best to worst. Drawings with 3+ looks rank above ones with 1–2,
 * which rank above unseen ones, so an untested drawing never outranks a tested one.
 */
export function rankOrder(drawings) {
  return drawings
    .map((drawing, index) => ({ drawing, index }))
    .sort((a, b) => {
      const tier = tierOf(b.drawing) - tierOf(a.drawing);
      if (tier !== 0) return tier;
      const gap =
        rankScore(b.drawing.k, b.drawing.n, b.drawing.speed) - rankScore(a.drawing.k, a.drawing.n, a.drawing.speed);
      if (Math.abs(gap) > 1e-9) return gap;
      return a.index - b.index;
    })
    .map((item) => item.index);
}

/** Crown the drawing whose worst plausible score is highest, once it has been seen. */
export function winnerIndex(drawings) {
  if (drawings.length === 0) return 0;
  return rankOrder(drawings)[0];
}

export function assertWordList() {
  return WORDS;
}
