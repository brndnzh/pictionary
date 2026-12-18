import { createGuest } from "@pictionary/core/accounts";
import { startOrResume } from "@pictionary/core/play";
import { assertSameOrigin, jsonError } from "@/lib/http";
import { getCurrentUser, setSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    let user = await getCurrentUser();
    if (!user) {
      user = await createGuest();
      await setSession(user.id);
    }
    const play = await startOrResume(user.id);
    return Response.json({ play, username: user.username, isGuest: user.isGuest });
  } catch (error) {
    return jsonError(error);
  }
}
