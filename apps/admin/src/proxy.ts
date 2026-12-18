import { NextResponse, type NextRequest } from "next/server";

const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);

function hostname(host: string | null) {
  if (!host) return "";
  return host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.split(":")[0];
}

/**
 * The editor has no login, so it must only answer this machine.
 * The Host check stops DNS rebinding. The Origin check stops other sites posting through your browser.
 */
export function proxy(request: NextRequest) {
  const host = request.headers.get("host");
  if (!LOCAL.has(hostname(host))) return new NextResponse("Local only.", { status: 403 });
  if (request.method !== "GET" && request.method !== "HEAD") {
    const origin = request.headers.get("origin");
    let originHost = "";
    try {
      originHost = origin ? new URL(origin).host : "";
    } catch {
      /* treated as foreign */
    }
    if (originHost !== host) return new NextResponse("Bad origin.", { status: 403 });
  }
  return NextResponse.next();
}
