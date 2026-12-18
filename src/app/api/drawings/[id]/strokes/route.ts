import { strokesFor } from "@/lib/game";
import { devToolsAllowed, getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID.test(id)) return Response.json({ error: "Not found." }, { status: 404 });
  const user = await getCurrentUser();
  const strokes = await strokesFor(user?.id ?? null, id, devToolsAllowed(request));
  if (!strokes) return Response.json({ error: "Not found." }, { status: 404 });
  return Response.json(strokes);
}
