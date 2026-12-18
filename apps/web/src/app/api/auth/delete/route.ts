import { deleteUser } from "@pictionary/core/accounts";
import { GameError } from "@pictionary/core/errors";
import { assertSameOrigin, jsonError } from "@/lib/http";
import { clearSession, getCurrentUser } from "@/lib/session";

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
