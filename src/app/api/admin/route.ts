import { GameError } from "@/lib/auth";
import { addToQueue, claimAdmin, moveQueueItem, removeQueueItem } from "@/lib/game";
import { assertSameOrigin, getCurrentUser, jsonError, readJson } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await getCurrentUser();
    if (!user) throw new GameError("Sign in again.", 401);
    const body = await readJson(request);
    const action = String(body.action ?? "");
    if (action === "claim") claimAdmin(user.id);
    else if (action === "add") addToQueue(user.id, String(body.word ?? ""), body.cells ?? null);
    else if (action === "move") moveQueueItem(user.id, String(body.id ?? ""), Number(body.dir ?? 0));
    else if (action === "remove") removeQueueItem(user.id, String(body.id ?? ""));
    else throw new GameError("Unknown action.");
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
