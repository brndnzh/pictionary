import { createGuest, findUser } from "@pictionary/core/accounts";
import { currentDay } from "@pictionary/core/calendar";
import { GameError } from "@pictionary/core/errors";
import { readDb } from "@pictionary/core/store";
import { assertSameOrigin, jsonError, readJson } from "@/lib/http";
import { getCurrentUser, setSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Player switching for testing the site as several people. Day controls live in apps/admin. */
function allowed(request: Request) {
  if (process.env.DEV_TOOLS === "1") return true;
  const host = (request.headers.get("host") ?? "").split(":")[0];
  return host === "localhost" || host === "127.0.0.1";
}

export async function GET(request: Request) {
  try {
    if (!allowed(request)) throw new GameError("Not available.", 404);
    const [db, you] = await Promise.all([readDb(), getCurrentUser()]);
    const day = currentDay(db);
    const players = [...db.users]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 12)
      .map((user) => ({
        id: user.id,
        username: user.username,
        played: db.plays.some((play) => play.userId === user.id && play.dayId === day.id),
      }));
    return Response.json({ you: you?.id ?? null, players });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    if (!allowed(request)) throw new GameError("Not available.", 404);
    assertSameOrigin(request);
    const body = await readJson(request);
    const user =
      body.action === "new-player"
        ? await createGuest()
        : body.action === "switch-player"
          ? await findUser(String(body.userId ?? ""))
          : null;
    if (!user) throw new GameError("No such player.", 404);
    await setSession(user.id);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
