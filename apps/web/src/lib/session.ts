import { cookies } from "next/headers";
import { createSession, endSession, userForToken } from "@pictionary/core/accounts";

const COOKIE = "inkday_session";
const MAX_AGE = 60 * 60 * 24 * 60;

export async function setSession(userId: string) {
  const token = await createSession(userId);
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
  if (token) await endSession(token);
  jar.set(COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}

export async function getCurrentUser() {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? userForToken(token) : null;
}
