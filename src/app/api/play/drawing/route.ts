import { submitDrawing } from "@/lib/game";
import { assertSameOrigin, getCurrentUser, jsonError, readJson } from "@/lib/session";
import { GameError } from "@/lib/auth";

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
