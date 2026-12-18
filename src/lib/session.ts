import { cookies } from "next/headers";
import { findUser, GameError, newToken, tokenHash } from "./auth";
import { mutate, readDb, type User } from "./store";

const COOKIE = "inkday_session";
const MAX_AGE = 60 * 60 * 24 * 60;

export async function setSession(userId: string) {
  const token = newToken();
  await mutate((db) => {
    db.sessions.push({
      id: crypto.randomUUID(),
      userId,
      tokenHash: tokenHash(token),
      createdAt: new Date().toISOString(),
    });
    const mine = db.sessions.filter((session) => session.userId === userId);
    if (mine.length > 8) {
      const drop = new Set(mine.slice(0, mine.length - 8).map((session) => session.id));
      db.sessions = db.sessions.filter((session) => !drop.has(session.id));
    }
  });
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    const hash = tokenHash(token);
    await mutate((db) => {
      db.sessions = db.sessions.filter((session) => session.tokenHash !== hash);
    });
  }
  jar.set(COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}

export async function getCurrentUser(): Promise<User | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const hash = tokenHash(token);
  const db = await readDb();
  const session = db.sessions.find((item) => item.tokenHash === hash);
  if (!session) return null;
  return db.users.find((user) => user.id === session.userId) ?? null;
}

export async function userById(id: string) {
  return findUser(id);
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const host = request.headers.get("host");
  let originHost = "";
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new GameError("Bad origin.", 403);
  }
  if (originHost !== host) throw new GameError("Bad origin.", 403);
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return {};
    return body as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function devToolsAllowed(request: Request) {
  return devToolsFromHost(request.headers.get("host"));
}

export function devToolsFromHost(hostHeader: string | null) {
  if (process.env.DEV_TOOLS === "1") return true;
  const host = (hostHeader ?? "").split(":")[0].replace(/^\[|\]$/g, "");
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

export function jsonError(error: unknown) {
  const status = error instanceof GameError ? error.status : 500;
  if (status >= 500) console.error(error);
  const message = status < 500 && error instanceof Error ? error.message : "Something went wrong.";
  return Response.json({ error: message }, { status });
}
