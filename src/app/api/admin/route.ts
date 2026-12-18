import { GameError } from "@/lib/auth";
import {
  addToQueue,
  banPlayer,
  claimAdmin,
  dismissReport,
  holdDrawing,
  moveQueueItem,
  removeQueueItem,
  unbanPlayer,
} from "@/lib/game";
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
    if (action === "claim") await claimAdmin(user.id);
    else if (action === "add") await addToQueue(user.id, String(body.word ?? ""), body.cells ?? null);
    else if (action === "move") await moveQueueItem(user.id, String(body.id ?? ""), Number(body.dir ?? 0));
    else if (action === "remove") await removeQueueItem(user.id, String(body.id ?? ""));
    else if (action === "dismiss") await dismissReport(user.id, String(body.id ?? ""));
    else if (action === "hold") await holdDrawing(user.id, String(body.drawingId ?? ""));
    else if (action === "ban") await banPlayer(user.id, String(body.userId ?? ""));
    else if (action === "unban") await unbanPlayer(user.id, String(body.userId ?? ""));
    else throw new GameError("Unknown action.");
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
