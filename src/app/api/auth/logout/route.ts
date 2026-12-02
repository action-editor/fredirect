import type { NextRequest } from "@/compat/next-server";
import { safeNextPath } from "@/lib/sites/next-path";
import { clearSessionCookieHeaders } from "@/lib/auth/signing";

export const runtime = "nodejs";

/** Clears the first-party session and returns to a same-site path. */
export async function GET(request: NextRequest): Promise<Response> {
  const next = safeNextPath(request.nextUrl.searchParams.get("next"), "/");
  const headers = new Headers({
    Location: new URL(next, request.url).toString(),
  });
  for (const cookie of clearSessionCookieHeaders()) {
    headers.append("Set-Cookie", cookie);
  }
  return new Response(null, { status: 302, headers });
}
