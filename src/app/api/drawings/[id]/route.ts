import fs from "fs";
import { absoluteDrawingPath, drawingAccess } from "@/lib/game";
import { devToolsAllowed, getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const user = await getCurrentUser();
  const allowed = devToolsAllowed(request) || drawingAccess(user?.id ?? null, id) === "ok";
  if (!allowed) return new Response(null, { status: 404 });
  const file = absoluteDrawingPath(id);
  if (!fs.existsSync(file)) return new Response(null, { status: 404 });
  const bytes = fs.readFileSync(file);
  return new Response(bytes, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
