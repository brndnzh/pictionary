import { GameError } from "@pictionary/core/errors";

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  let originHost = "";
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new GameError("Bad origin.", 403);
  }
  if (originHost !== request.headers.get("host")) throw new GameError("Bad origin.", 403);
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return {};
    return body as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function jsonError(error: unknown) {
  const status = error instanceof GameError ? error.status : 500;
  if (status >= 500) console.error(error);
  const message = status < 500 && error instanceof Error ? error.message : "Something went wrong.";
  return Response.json({ error: message }, { status });
}
