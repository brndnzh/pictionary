import { verifyLogin } from "@pictionary/core/accounts";
import { GameError } from "@pictionary/core/errors";
import { assertSameOrigin, jsonError, readJson } from "@/lib/http";
import { setSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const attempts = new Map<string, number[]>();

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const now = Date.now();
    const recent = (attempts.get(ip) ?? []).filter((stamp) => now - stamp < 15 * 60 * 1000);
    if (recent.length >= 30) throw new GameError("Too many attempts. Wait a bit.", 429);
    recent.push(now);
    attempts.set(ip, recent);

    const body = await readJson(request);
    const user = await verifyLogin(String(body.username ?? "").slice(0, 32), String(body.password ?? ""));
    if (!user) throw new GameError("Wrong username or password.", 401);
    await setSession(user.id);
    return Response.json({ username: user.username });
  } catch (error) {
    return jsonError(error);
  }
}
