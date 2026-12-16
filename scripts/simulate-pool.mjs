/**
 * How many looks does a day actually have?
 * N people draw N pictures and make about N guesses.
 * Run: node scripts/simulate-pool.mjs
 */
const PRIOR_K = 2;
const PRIOR_N = 4;
const TRIALS = 80;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wilson(k, n, z = 1.28155) {
  if (n <= 0) return 0;
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = p + z2 / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  return (centre - margin) / denom;
}

function wilsonHigh(k, n, z = 1.28155) {
  if (n <= 0) return 1;
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = p + z2 / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  return (centre + margin) / denom;
}

function lcb(k, n) {
  return wilson(PRIOR_K + k, PRIOR_N + n);
}

function ucb(k, n) {
  return wilsonHigh(PRIOR_K + k, PRIOR_N + n);
}

function mean(k, n) {
  return (PRIOR_K + k) / (PRIOR_N + n);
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

function thompson(rand, k, n) {
  const a = gammaSample(rand, PRIOR_K + k);
  const b = gammaSample(rand, PRIOR_N - PRIOR_K + (n - k));
  return a / (a + b);
}

function quality(rand) {
  const roll = rand();
  if (roll < 0.15) return 0.9;
  if (roll < 0.45) return 0.68;
  return 0.42;
}

function observe(rand, drawing) {
  const hit = rand() < drawing.q;
  drawing.n += 1;
  if (hit) drawing.k += 1;
}

function naivePick(rand, drawings) {
  const scores = drawings.map((d) => mean(d.k, d.n) ** 1.5);
  const sum = scores.reduce((a, b) => a + b, 0);
  const n = drawings.length;
  const weights = scores.map((s) => 0.72 * (s / sum) + 0.28 / n);
  let roll = rand();
  for (let i = 0; i < weights.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return drawings[i];
  }
  return drawings[drawings.length - 1];
}

function naiveWinner(drawings) {
  return drawings.reduce((best, d) => (mean(d.k, d.n) > mean(best.k, best.n) ? d : best));
}

function lcbWinner(drawings, minN) {
  const pool = drawings.filter((d) => d.n >= minN);
  if (pool.length === 0) return null;
  return pool.reduce((best, d) => (lcb(d.k, d.n) > lcb(best.k, best.n) ? d : best));
}

function ladderPick(rand, drawings, ladderSize) {
  const seen = drawings.filter((d) => d.n > 0);
  const unseen = drawings.filter((d) => d.n === 0);
  if (seen.length < ladderSize && unseen.length) return unseen[0];
  if (seen.length >= ladderSize && unseen.length && rand() < 0.22) {
    return unseen[Math.floor(rand() * unseen.length)];
  }
  const ladder = [...seen].sort((a, b) => ucb(b.k, b.n) - ucb(a.k, a.n)).slice(0, ladderSize);
  const choice = ladder[Math.floor(rand() * ladder.length)];
  if (!choice) return drawings[0];
  let best = -1;
  let pick = ladder[0];
  for (const d of ladder) {
    const sample = thompson(rand, d.k, d.n);
    if (sample > best) {
      best = sample;
      pick = d;
    }
  }
  if (rand() < 0.12) return choice;
  return pick;
}

function runDay(rand, players, policy, extraRatings) {
  const drawings = [];
  const add = () => {
    drawings.push({ q: quality(rand), k: 0, n: 0, id: drawings.length });
  };
  add();
  for (let player = 1; player < players; player += 1) {
    const shown =
      policy === "naive" || policy === "lcb"
        ? naivePick(rand, drawings)
        : ladderPick(rand, drawings, 8);
    observe(rand, shown);
    add();
    if (extraRatings > 0) {
      const rated = drawings.filter((d) => d.n > 0 && d !== shown);
      for (let r = 0; r < extraRatings && rated.length; r += 1) {
        const pick = rated.splice(Math.floor(rand() * rated.length), 1)[0];
        observe(rand, pick);
      }
    }
  }
  const winner =
    policy === "naive"
      ? naiveWinner(drawings)
      : lcbWinner(drawings, 3) || lcbWinner(drawings, 1) || naiveWinner(drawings);
  const strong = drawings.filter((d) => d.q >= 0.68);
  const strongSeen = strong.filter((d) => d.n > 0);
  const bestPossible = drawings.reduce((b, d) => (d.q > b.q ? d : b));
  return {
    winnerStrong: winner.q >= 0.68,
    winnerGreat: winner.q >= 0.9,
    winnerN: winner.n,
    winnerQ: winner.q,
    gap: bestPossible.q - winner.q,
    strongMissed: strong.length - strongSeen.length,
    strong: strong.length,
    meanN: drawings.reduce((s, d) => s + d.n, 0) / drawings.length,
    topN: Math.max(...drawings.map((d) => d.n)),
  };
}

function summarize(name, players, policy, extra, seed) {
  const rand = mulberry32(seed);
  const rows = [];
  for (let i = 0; i < TRIALS; i += 1) rows.push(runDay(rand, players, policy, extra));
  const avg = (key) => rows.reduce((s, row) => s + row[key], 0) / rows.length;
  return {
    name,
    players,
    extra,
    winnerStrong: `${Math.round(avg("winnerStrong") * 100)}%`,
    winnerGreat: `${Math.round(avg("winnerGreat") * 100)}%`,
    winnerLooks: avg("winnerN").toFixed(1),
    qualityGap: avg("gap").toFixed(2),
    strongNeverSeen: `${Math.round((avg("strongMissed") / avg("strong")) * 100)}%`,
    meanLooks: avg("meanN").toFixed(2),
    busiest: avg("topN").toFixed(1),
  };
}

const jobs = [];
for (const players of [40, 200]) {
  jobs.push(summarize("naive mean", players, "naive", 0, 1));
  jobs.push(summarize("same picks, LCB winner", players, "lcb", 0, 1));
  jobs.push(summarize("ladder of 8", players, "ladder", 0, 1));
  jobs.push(summarize("ladder + 3 extra ratings", players, "ladder", 3, 1));
}

console.table(jobs);
