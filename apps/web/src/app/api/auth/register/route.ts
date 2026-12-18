import { register } from "@pictionary/core/accounts";
import { GameError } from "@pictionary/core/errors";
import { assertSameOrigin, jsonError, readJson } from "@/lib/http";
import { getCurrentUser, setSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const attempts = new Map<string, number[]>();

function limited(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const recent = (attempts.get(ip) ?? []).filter((stamp) => now - stamp < 60 * 60 * 1000);
  if (recent.length >= 20) return true;
  recent.push(now);
  attempts.set(ip, recent);
  return false;
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (limited(request)) throw new GameError("Too many attempts. Wait a bit.", 429);
    const current = await getCurrentUser();
    if (current && !current.isGuest) throw new GameError("You're already logged in.", 409);
    const body = await readJson(request);
    const password = String(body.password ?? "");
    if (password !== String(body.confirm ?? "")) throw new GameError("Those passwords don't match.");
    const user = await register(current?.id ?? null, String(body.username ?? ""), password);
    await setSession(user.id);
    return Response.json({ username: user.username });
  } catch (error) {
    return jsonError(error);
  }
}
