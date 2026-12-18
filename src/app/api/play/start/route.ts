import { createGuest } from "@/lib/auth";
import { startOrResume } from "@/lib/game";
import { assertSameOrigin, devToolsAllowed, getCurrentUser, jsonError, setSession } from "@/lib/session";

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
    return Response.json({
      play,
      username: user.username,
      isGuest: user.isGuest,
      dev: devToolsAllowed(request),
    });
  } catch (error) {
    return jsonError(error);
  }
}
