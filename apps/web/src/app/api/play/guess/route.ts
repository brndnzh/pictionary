import { GameError } from "@pictionary/core/errors";
import { submitGuess } from "@pictionary/core/play";
import { assertSameOrigin, jsonError, readJson } from "@/lib/http";
import { getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await getCurrentUser();
    if (!user) throw new GameError("Start the game first.", 401);
    const body = await readJson(request);
    const guess = typeof body.guess === "string" ? body.guess : "";
    const play = await submitGuess(user.id, guess);
    return Response.json({ play });
  } catch (error) {
    return jsonError(error);
  }
}
