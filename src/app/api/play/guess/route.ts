import { submitGuess } from "@/lib/game";
import { assertSameOrigin, getCurrentUser, jsonError, readJson } from "@/lib/session";
import { GameError } from "@/lib/auth";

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
