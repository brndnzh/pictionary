import { GameError } from "@pictionary/core/errors";
import { submitDrawing } from "@pictionary/core/play";
import { assertSameOrigin, jsonError, readJson } from "@/lib/http";
import { getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await getCurrentUser();
    if (!user) throw new GameError("Start the game first.", 401);
    const body = await readJson(request);
    const play = await submitDrawing(user.id, body.cells);
    return Response.json({ play });
  } catch (error) {
    return jsonError(error);
  }
}
