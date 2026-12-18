import { anyDrawingPng, queuePng } from "@pictionary/core/editor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await context.params;
  const bytes = kind === "queue" ? await queuePng(id) : kind === "drawing" ? await anyDrawingPng(id) : null;
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
  });
}
