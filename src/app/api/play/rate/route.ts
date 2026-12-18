import { GameError } from "@/lib/auth";
import { rateDrawing } from "@/lib/game";
import { assertSameOrigin, getCurrentUser, jsonError, readJson } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await getCurrentUser();
    if (!user) throw new GameError("Play first.", 401);
    const body = await readJson(request);
    const result = await rateDrawing(user.id, String(body.drawingId ?? ""), Boolean(body.good));
    return Response.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
