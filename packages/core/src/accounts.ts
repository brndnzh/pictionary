import { createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { containsProfanity } from "./rules/fairplay.mjs";
import { GameError } from "./errors";
import { HOUSE_BYLINE, mutate, readDb, type User } from "./store";

const SESSIONS_PER_USER = 8;

function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 }).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string) {
  const [scheme, salt, hash] = stored.split(":");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const next = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
  const previous = Buffer.from(hash, "hex");
  if (next.length !== previous.length) return false;
  return timingSafeEqual(next, previous);
}

const USERNAME = /^[a-z0-9_]{3,16}$/i;
const RESERVED = new Set(["anonymous", "inkday", "pictionary", HOUSE_BYLINE]);

export function validateUsername(username: string) {
  const display = username.trim();
  if (!USERNAME.test(display)) {
    throw new GameError("Usernames are 3–16 characters: letters, numbers, underscore.");
  }
  const key = display.toLowerCase();
  if (RESERVED.has(key) || key.startsWith("guest-") || key.startsWith("guest_")) {
    throw new GameError("Pick a different username.");
  }
  if (containsProfanity(display)) throw new GameError("Pick a family-friendly username.");
  return { display, key };
}

export function validatePassword(password: string) {
  if (password.length < 8 || password.length > 72) {
    throw new GameError("Passwords need 8 to 72 characters.");
  }
}

export function publicUser(user: User) {
  return { id: user.id, username: user.username, isGuest: user.isGuest };
}

export async function findUser(id: string) {
  const db = await readDb();
  return db.users.find((user) => user.id === id) ?? null;
}

export async function createGuest(): Promise<User> {
  return mutate((db) => {
    let username = "";
    for (let attempt = 0; attempt < 30; attempt += 1) {
      username = `Guest-${1000 + Math.floor(Math.random() * 9000)}`;
      if (!db.users.some((user) => user.usernameKey === username.toLowerCase())) break;
    }
    const user: User = {
      id: crypto.randomUUID(),
      username,
      usernameKey: username.toLowerCase(),
      passwordHash: null,
      isGuest: true,
      banned: false,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    return user;
  });
}

/** Signs up. A guest who signs up keeps their plays and drawings under the new name. */
export async function register(currentUserId: string | null, username: string, password: string): Promise<User> {
  const { display, key } = validateUsername(username);
  validatePassword(password);
  const passwordHash = hashPassword(password);
  return await mutate((db) => {
    if (db.users.some((user) => user.usernameKey === key && user.id !== currentUserId)) {
      throw new GameError("That username is taken.");
    }
    const current = currentUserId ? db.users.find((user) => user.id === currentUserId) : null;
    if (current && !current.isGuest) throw new GameError("You're already logged in.", 409);
    if (current) {
      current.username = display;
      current.usernameKey = key;
      current.passwordHash = passwordHash;
      current.isGuest = false;
      for (const drawing of db.drawings) {
        if (drawing.userId === current.id) drawing.username = display;
      }
      return current;
    }
    const user: User = {
      id: crypto.randomUUID(),
      username: display,
      usernameKey: key,
      passwordHash,
      isGuest: false,
      banned: false,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    return user;
  });
}

export async function verifyLogin(username: string, password: string) {
  const db = await readDb();
  const key = username.trim().toLowerCase();
  const user = db.users.find((item) => item.usernameKey === key && item.passwordHash);
  if (!user?.passwordHash || !verifyPassword(password, user.passwordHash) || user.banned) return null;
  return user;
}

/** Deletes the account. Its drawings stay in the game, credited to Anonymous. */
export async function deleteUser(userId: string) {
  await mutate((db) => {
    db.users = db.users.filter((user) => user.id !== userId);
    db.sessions = db.sessions.filter((session) => session.userId !== userId);
    db.plays = db.plays.filter((play) => play.userId !== userId);
    for (const drawing of db.drawings) {
      if (drawing.userId === userId) drawing.username = "Anonymous";
    }
  });
}

/** Returns the token to put in the cookie. Only its hash is stored. */
export async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  await mutate((db) => {
    db.sessions.push({
      id: crypto.randomUUID(),
      userId,
      tokenHash: tokenHash(token),
      createdAt: new Date().toISOString(),
    });
    const mine = db.sessions.filter((session) => session.userId === userId);
    if (mine.length > SESSIONS_PER_USER) {
      const drop = new Set(mine.slice(0, mine.length - SESSIONS_PER_USER).map((session) => session.id));
      db.sessions = db.sessions.filter((session) => !drop.has(session.id));
    }
  });
  return token;
}

export async function userForToken(token: string) {
  const hash = tokenHash(token);
  const db = await readDb();
  const session = db.sessions.find((item) => item.tokenHash === hash);
  if (!session) return null;
  return db.users.find((user) => user.id === session.userId) ?? null;
}

export async function endSession(token: string) {
  const hash = tokenHash(token);
  await mutate((db) => {
    db.sessions = db.sessions.filter((session) => session.tokenHash !== hash);
  });
}
