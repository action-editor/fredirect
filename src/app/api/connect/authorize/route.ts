import type { NextRequest } from "@/compat/next-server";
import { readSessionCookie, SESSION_COOKIE } from "@/lib/auth/signing";
import {
  allowedRedirect,
  getConnectClient,
  MAX_STATE_LENGTH,
  withParams,
} from "@/lib/connect/clients";
import { createConnectCode } from "@/lib/connect/codes";

export const dynamic = "force-dynamic";

/**
 * The Allow button on /connect (a form post from this site). Makes a one-time code for the
 * signed-in account and sends the browser back to the app with it. Cancel is a plain link on
 * the page and never reaches here.
 */
export async function POST(request: NextRequest): Promise<Response> {
  // A form post from another site must not connect an account: the browser sends Origin.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || safeHost(origin) !== host.toLowerCase()) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const userId = readSessionCookie(request.cookies.get(SESSION_COOKIE)?.value);
  if (!userId) return Response.json({ error: "Sign in first" }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const clientId = String(form?.get("client_id") ?? "");
  const client = getConnectClient(clientId);
  const redirectUri = client
    ? allowedRedirect(client, String(form?.get("redirect_uri") ?? ""))
    : null;
  if (!client || !redirectUri) {
    return Response.json({ error: "This app cannot connect here" }, { status: 400 });
  }
  const state = String(form?.get("state") ?? "").slice(0, MAX_STATE_LENGTH);
  const code = await createConnectCode({ userId, clientId: client.id, redirectUri });
  return new Response(null, {
    status: 303,
    headers: { Location: withParams(redirectUri, { code, state }), "Cache-Control": "no-store" },
  });
}

function safeHost(origin: string): string | null {
  try {
    return new URL(origin).host.toLowerCase();
  } catch {
    return null;
  }
}
