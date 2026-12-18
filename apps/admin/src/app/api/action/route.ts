import * as editor from "@pictionary/core/editor";
import { GameError } from "@pictionary/core/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = Record<string, unknown>;

const ACTIONS: Record<string, (body: Body) => Promise<unknown>> = {
  "queue.add": (body) => editor.addToQueue(String(body.word ?? ""), body.cells ?? null),
  "queue.move": (body) => editor.moveQueueItem(String(body.id), Number(body.dir)),
  "queue.remove": (body) => editor.removeQueueItem(String(body.id)),
  "report.dismiss": (body) => editor.dismissReport(String(body.id)),
  "drawing.hold": (body) => editor.holdDrawing(String(body.id)),
  "drawing.release": (body) => editor.releaseDrawing(String(body.id)),
  "player.ban": (body) => editor.banPlayer(String(body.id)),
  "player.unban": (body) => editor.unbanPlayer(String(body.id)),
  "test.newDay": () => editor.testNewDay(),
  "test.resetDay": () => editor.testResetDay(),
  "test.setWord": (body) => editor.testSetWord(String(body.word ?? "")),
  "test.bypass": (body) => editor.setBypassReview(Boolean(body.on)),
};

export async function POST(request: Request) {
  try {
    const body = ((await request.json().catch(() => ({}))) ?? {}) as Body;
    const run = ACTIONS[String(body.action)];
    if (!run) throw new GameError("Unknown action.", 400);
    return Response.json({ ok: true, result: (await run(body)) ?? null });
  } catch (error) {
    const status = error instanceof GameError ? error.status : 500;
    if (status >= 500) console.error(error);
    return Response.json({ error: error instanceof Error ? error.message : "Failed." }, { status });
  }
}
