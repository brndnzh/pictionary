import { GameError, createGuest, findUser } from "@/lib/auth";
import {
  devNewDay,
  devRelease,
  devResetDay,
  devSetBypass,
  devSetWord,
  devSnapshot,
  devBan,
} from "@/lib/game";
import { assertSameOrigin, devToolsAllowed, getCurrentUser, jsonError, readJson, setSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    if (!devToolsAllowed(request)) throw new GameError("Not available.", 404);
    const user = await getCurrentUser();
    return Response.json(await devSnapshot(user?.id ?? null));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    if (!devToolsAllowed(request)) throw new GameError("Not available.", 404);
    assertSameOrigin(request);
    const body = await readJson(request);
    const action = String(body.action ?? "");
    if (action === "new-player") {
      const user = await createGuest();
      await setSession(user.id);
      return Response.json({ ok: true, username: user.username });
    }
    if (action === "switch-user") {
      const user = await findUser(String(body.userId ?? ""));
      if (!user) throw new GameError("No such player.", 404);
      await setSession(user.id);
      return Response.json({ ok: true, username: user.username });
    }
    if (action === "new-day") await devNewDay();
    else if (action === "reset-day") await devResetDay();
    else if (action === "set-word") await devSetWord(String(body.word ?? ""));
    else if (action === "bypass") await devSetBypass(Boolean(body.on));
    else if (action === "release") await devRelease(String(body.drawingId ?? ""));
    else if (action === "ban") await devBan(String(body.userId ?? ""));
    else throw new GameError("Unknown dev action.");
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
