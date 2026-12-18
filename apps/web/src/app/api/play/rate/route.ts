import { GameError } from "@pictionary/core/errors";
import { rateDrawing } from "@pictionary/core/play";
import { assertSameOrigin, jsonError, readJson } from "@/lib/http";
import { getCurrentUser } from "@/lib/session";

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
