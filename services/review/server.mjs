/**
 * Drawing review. No hosted AI API.
 * OCR: tesseract.js. Explicit-image check: NSFWJS on the TensorFlow.js CPU backend.
 * Both run in this side process so the web app doesn't have to bundle them.
 *
 * Locally: TCP on 127.0.0.1:39221, one JSON line in, { id, cells, word }, one JSON line out,
 * { id, ok, reasons, debug }. The site starts this process itself.
 * Hosted: set REVIEW_HTTP_PORT and REVIEW_TOKEN to serve POST /review instead.
 */
import crypto from "crypto";
import fs from "fs";
import http from "http";
import net from "net";
import path from "path";
import { PNG } from "pngjs";
import { containsProfanity, mentionsTarget } from "@pictionary/core/rules/fairplay";
import { renderGridPng } from "@pictionary/core/rules/grid";
import { sanitizeCells } from "@pictionary/core/rules/palette";

const PORT = 39221;
const HOST = "127.0.0.1";
const PAPER = [243, 234, 215];
const DATA_DIR = process.env.PICTIONARY_DATA_DIR || path.join(import.meta.dirname, "..", "..", "data");

let workerPromise = null;
let modelPromise = null;

function analyzePixels(png) {
  const { width, height, data } = png;
  if (width < 64 || height < 64 || width > 1600 || height > 1600) {
    return { ok: false, reasons: ["That drawing is the wrong size."], debug: { width, height } };
  }
  let ink = 0;
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  const colors = new Set();
  const pixels = width * height;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const dr = Math.abs(data[index] - PAPER[0]);
      const dg = Math.abs(data[index + 1] - PAPER[1]);
      const db = Math.abs(data[index + 2] - PAPER[2]);
      const alpha = data[index + 3];
      if ((x + y) % 4 === 0) {
        colors.add(`${data[index] >> 4},${data[index + 1] >> 4},${data[index + 2] >> 4}`);
      }
      if (alpha > 200 && (dr > 40 || dg > 40 || db > 40)) {
        ink += 1;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  const coverage = ink / pixels;
  const colorCount = colors.size;
  const boxW = maxX - minX;
  const boxH = maxY - minY;
  const debug = { coverage, colorCount, boxW, boxH, width, height };
  if (coverage < 0.0015 || boxW < 36 || boxH < 36) {
    return { ok: false, reasons: ["It looks blank."], debug };
  }
  if (coverage > 0.92) {
    return { ok: false, reasons: ["It looks filled in, not drawn."], debug };
  }
  if (colorCount > 280) {
    return { ok: false, reasons: ["It looks like a photo, not a drawing."], debug, continueReview: true };
  }
  return { ok: true, reasons: [], debug, continueReview: true };
}

async function ocr(pngBytes) {
  if (!workerPromise) {
    workerPromise = (async () => {
      const tesseract = await import("tesseract.js");
      const createWorker = tesseract.createWorker ?? tesseract.default?.createWorker;
      if (!createWorker) throw new Error("tesseract.js did not load.");
      const cachePath = path.join(DATA_DIR, "tess");
      fs.mkdirSync(cachePath, { recursive: true });
      const worker = await createWorker("eng", 1, { cachePath });
      return worker;
    })();
  }
  const worker = await workerPromise;
  const result = await worker.recognize(pngBytes);
  return result.data;
}

function tensorFromPng(tf, png) {
  const size = 224;
  const { width, height, data } = png;
  const values = new Float32Array(size * size * 3);
  for (let y = 0; y < size; y += 1) {
    const sourceY = Math.min(height - 1, Math.floor(((y + 0.5) * height) / size));
    for (let x = 0; x < size; x += 1) {
      const sourceX = Math.min(width - 1, Math.floor(((x + 0.5) * width) / size));
      const index = (sourceY * width + sourceX) * 4;
      const alpha = data[index + 3] / 255;
      const offset = (y * size + x) * 3;
      values[offset] = data[index] * alpha + PAPER[0] * (1 - alpha);
      values[offset + 1] = data[index + 1] * alpha + PAPER[1] * (1 - alpha);
      values[offset + 2] = data[index + 2] * alpha + PAPER[2] * (1 - alpha);
    }
  }
  return tf.tensor3d(values, [size, size, 3]);
}

async function nsfw(png) {
  if (!modelPromise) {
    modelPromise = (async () => {
      const tf = await import("@tensorflow/tfjs");
      await import("@tensorflow/tfjs-backend-cpu");
      if (tf.getBackend() !== "cpu") await tf.setBackend("cpu");
      await tf.ready();
      tf.enableProdMode?.();
      const nsfwjs = await import("nsfwjs");
      const load = nsfwjs.load ?? nsfwjs.default?.load;
      if (!load) throw new Error("nsfwjs did not load.");
      const model = await load();
      return { tf, model };
    })();
  }
  const { tf, model } = await modelPromise;
  const tensor = tensorFromPng(tf, png);
  try {
    return await model.classify(tensor);
  } finally {
    tensor.dispose?.();
  }
}

function nsfwReason(predictions) {
  const score = Object.fromEntries(predictions.map((item) => [item.className, item.probability]));
  const porn = score.Porn ?? 0;
  const hentai = score.Hentai ?? 0;
  const sexy = score.Sexy ?? 0;
  if (porn >= 0.55 || hentai >= 0.55 || porn + hentai >= 0.7 || sexy >= 0.88) {
    return "It didn't pass the family-friendly check.";
  }
  return null;
}

async function review({ cells: rawCells, word }) {
  const cells = sanitizeCells(rawCells);
  if (!cells) return { ok: false, reasons: ["That grid is the wrong size."], debug: {} };
  const pngBytes = Buffer.from(renderGridPng(cells));
  const png = PNG.sync.read(pngBytes);
  const pixels = analyzePixels(png);
  const debug = { ...pixels.debug };
  const reasons = [...pixels.reasons];
  if (!pixels.continueReview && !pixels.ok) {
    return { ok: false, reasons, debug };
  }

  try {
    const data = await ocr(pngBytes);
    const words = Array.isArray(data.words) ? data.words : [];
    const confident = words.filter((item) => (item.confidence ?? 0) >= 58 && /[a-z]/i.test(item.text ?? ""));
    const text = confident.map((item) => item.text).join(" ");
    debug.ocrText = (text || data.text || "").replace(/\s+/g, " ").trim().slice(0, 180);
    debug.ocrConfidence = data.confidence ?? 0;
    const blob =
      (data.confidence ?? 0) >= 70 ? `${text} ${data.text ?? ""}` : text;
    if (blob && mentionsTarget(blob, word)) reasons.push("It looks like the word was written out.");
    if (blob && containsProfanity(blob)) reasons.push("It looks like it includes text that doesn't belong here.");
  } catch (error) {
    debug.error = error instanceof Error ? error.message : String(error);
    reasons.push("The text check couldn't run, so this drawing stayed out of the pool.");
  }

  try {
    const predictions = await nsfw(png);
    debug.nsfw = predictions.map((item) => ({
      className: item.className,
      probability: Number(item.probability.toFixed(4)),
    }));
    const flagged = nsfwReason(predictions);
    if (flagged) reasons.push(flagged);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    debug.error = debug.error ? `${debug.error} ${message}` : message;
    reasons.push("The family-friendly check couldn't run, so this drawing stayed out of the pool.");
  }

  const unique = [...new Set(reasons)];
  return { ok: unique.length === 0, reasons: unique, debug };
}

let chain = Promise.resolve();

function enqueue(task) {
  const run = chain.then(task, task);
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

const server = net.createServer((socket) => {
  let buf = "";
  socket.on("data", (chunk) => {
    buf += chunk.toString();
    let index = buf.indexOf("\n");
    while (index !== -1) {
      const line = buf.slice(0, index);
      buf = buf.slice(index + 1);
      index = buf.indexOf("\n");
      if (!line.trim()) continue;
      let request;
      try {
        request = JSON.parse(line);
      } catch {
        socket.write(`${JSON.stringify({ ok: false, reasons: ["Bad review request."], debug: {} })}\n`);
        continue;
      }
      safeReview(request).then((result) => {
        socket.write(`${JSON.stringify({ id: request.id, ...result })}\n`);
      });
    }
  });
});

function safeReview(request) {
  return enqueue(() => review(request)).catch((error) => ({
    ok: false,
    reasons: ["The automatic review couldn't run, so this drawing stayed out of the pool."],
    debug: { error: error instanceof Error ? error.message : String(error) },
  }));
}

function tokenMatches(header, token) {
  const given = Buffer.from(header ?? "");
  const wanted = Buffer.from(`Bearer ${token}`);
  return given.length === wanted.length && crypto.timingSafeEqual(given, wanted);
}

/** Hosted mode: POST /review with { cells, word } and the shared bearer token. */
function startHttp(port, token) {
  const web = http.createServer((request, response) => {
    const send = (status, body) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(body));
    };
    if (request.method === "GET" && request.url === "/health") return send(200, { ok: true });
    if (request.method !== "POST" || request.url !== "/review") return send(404, { error: "Not found." });
    if (!tokenMatches(request.headers.authorization, token)) return send(401, { error: "Bad token." });
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 64_000) request.destroy();
    });
    request.on("end", () => {
      let parsed;
      try {
        parsed = JSON.parse(body);
      } catch {
        return send(400, { error: "Bad review request." });
      }
      safeReview(parsed).then((result) => send(200, result));
    });
  });
  web.listen(port, "0.0.0.0", () => console.log(`listening on http://0.0.0.0:${port}`));
}

const httpPort = Number(process.env.REVIEW_HTTP_PORT);
if (httpPort) {
  const token = process.env.REVIEW_TOKEN;
  if (!token || token.length < 24) {
    console.error("Set REVIEW_TOKEN (24+ characters) before serving reviews over HTTP.");
    process.exit(1);
  }
  startHttp(httpPort, token);
} else {
  server.on("error", (error) => {
    console.error(error.message);
    process.exit(1);
  });
  server.listen(PORT, HOST, () => {
    console.log(`listening on ${HOST}:${PORT}`);
  });
}
