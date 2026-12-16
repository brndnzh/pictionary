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

function typoAllowance(target) {
  if (target.length <= 4) return 0;
  if (target.length >= 8) return 2;
  return 1;
}

function isTypo(token, target) {
  const allowed = typoAllowance(target);
  if (allowed === 0) return false;
  const base = token.endsWith("s") && token.length > target.length ? token.slice(0, -1) : token;
  if (base === target) return false;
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

export function assertWordList() {
  return WORDS;
}
