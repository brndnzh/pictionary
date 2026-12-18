import { randomBytes, scryptSync, timingSafeEqual, createHash } from "crypto";
import { mutate, readDb, type User } from "./store";
import { containsProfanity } from "./fairplay.mjs";

export class GameError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function newToken() {
  return randomBytes(32).toString("hex");
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 }).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string) {
  const [scheme, salt, hash] = stored.split(":");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const next = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
  const previous = Buffer.from(hash, "hex");
  if (next.length !== previous.length) return false;
  return timingSafeEqual(next, previous);
}

const USERNAME = /^[a-z0-9_]{3,16}$/i;

export function validateUsername(username: string) {
  const display = username.trim();
  if (!USERNAME.test(display)) {
    throw new GameError("Usernames are 3–16 characters: letters, numbers, underscore.");
  }
  const key = display.toLowerCase();
  if (key === "anonymous" || key === "inkday" || key.startsWith("guest-") || key.startsWith("guest_")) {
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

export async function findUser(id: string) {
  const db = await readDb();
  return db.users.find((user) => user.id === id) ?? null;
}

export function publicUser(user: User) {
  return { id: user.id, username: user.username, isGuest: user.isGuest };
}
