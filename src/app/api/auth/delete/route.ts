import { GameError } from "@/lib/auth";
import { deleteUser } from "@/lib/game";
import { assertSameOrigin, clearSession, getCurrentUser, jsonError } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await getCurrentUser();
    if (!user) throw new GameError("You're not signed in.", 401);
    await deleteUser(user.id);
    await clearSession();
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
