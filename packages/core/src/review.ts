import { spawn, type ChildProcess } from "child_process";
import crypto from "crypto";
import net from "net";
import path from "path";
import { repoRoot } from "./store/paths";

const PORT = 39221;
const HOST = "127.0.0.1";

let starting: Promise<void> | null = null;
let child: ChildProcess | null = null;

export type ReviewResult = {
  ok: boolean;
  reasons: string[];
  debug: Record<string, unknown>;
};

function canConnect() {
  return new Promise<boolean>((resolve) => {
    const socket = net.connect({ port: PORT, host: HOST });
    const finish = (ok: boolean) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(400, () => finish(false));
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
}

/** Starts services/review on this machine if nothing is listening yet. */
function ensureServer() {
  if (starting) return starting;
  starting = (async () => {
    if (await canConnect()) return;
    const root = repoRoot();
    const logs: string[] = [];
    child = spawn(process.execPath, [path.join(root, "services", "review", "server.mjs")], {
      cwd: root,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });
    const take = (chunk: Buffer) => {
      const line = chunk.toString().trim();
      if (!line) return;
      logs.push(line);
      if (logs.length > 40) logs.shift();
      console.log(`[review] ${line}`);
    };
    child.stdout?.on("data", take);
    child.stderr?.on("data", take);
    child.on("exit", (code) => {
      child = null;
      if (code) console.error(`[review] exited ${code}`);
    });
    for (let attempt = 0; attempt < 50; attempt += 1) {
      if (await canConnect()) return;
      if (child.exitCode !== null) {
        throw new Error(logs.slice(-8).join(" ") || "The review process stopped.");
      }
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    throw new Error("The review process did not start.");
  })().finally(() => {
    starting = null;
  });
  return starting;
}

async function reviewRemote(url: string, cells: number[], word: string): Promise<ReviewResult> {
  const response = await fetch(new URL("/review", url), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.REVIEW_TOKEN ?? ""}`,
    },
    body: JSON.stringify({ cells, word }),
    signal: AbortSignal.timeout(110_000),
  });
  if (!response.ok) throw new Error(`The review service answered ${response.status}.`);
  return (await response.json()) as ReviewResult;
}

/**
 * Asks the review service whether a drawing may join the pool.
 * With REVIEW_URL set it calls the hosted service. Otherwise it runs one on this machine.
 */
export async function reviewCells(cells: number[], word: string): Promise<ReviewResult> {
  const remote = process.env.REVIEW_URL;
  if (remote) return reviewRemote(remote, cells, word);
  await ensureServer();
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const socket = net.connect({ port: PORT, host: HOST });
    let buf = "";
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("Review timed out."));
    }, 120_000);
    socket.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    socket.on("data", (chunk) => {
      buf += chunk.toString();
      const index = buf.indexOf("\n");
      if (index === -1) return;
      clearTimeout(timer);
      socket.end();
      try {
        resolve(JSON.parse(buf.slice(0, index)) as ReviewResult);
      } catch (error) {
        reject(error);
      }
    });
    socket.on("connect", () => {
      socket.write(JSON.stringify({ id, cells, word }) + "\n");
    });
  });
}
