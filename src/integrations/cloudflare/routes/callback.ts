/** GET /api/auth/cloudflare/callback: Cloudflare's OAuth redirect; saves the connection and every account it can see. */
import type { NextRequest } from "@/compat/next-server";
import { cloudflareRedirectUri, exchangeCloudflareCode } from "../oauth";
import { labelForNewConnection, saveCloudflareConnection } from "../store";
import { safeNextPath } from "@/lib/sites/next-path";
import { verifyState } from "@/lib/auth/signing";

const STATE_TTL_MS = 15 * 60 * 1000;

type CloudflareState = {
  kind?: string;
  userId?: string;
  cv?: string;
  next?: string;
  origin?: string;
  ts?: number;
};

function back(request: NextRequest, next: string, flag: string): Response {
  const url = new URL(safeNextPath(next), request.url);
  url.searchParams.set("cloudflare", flag);
  return Response.redirect(url);
}

export async function GET(request: NextRequest) {
  const state = verifyState<CloudflareState>(request.nextUrl.searchParams.get("state"));
  const next = safeNextPath(state?.next, "/app");
  if (
    !state ||
    state.kind !== "cloudflare" ||
    !state.userId ||
    !state.cv ||
    !state.origin ||
    !state.ts ||
    Date.now() - state.ts > STATE_TTL_MS
  ) {
    return back(request, next, "failed");
  }
  const oauthError = request.nextUrl.searchParams.get("error");
  if (oauthError) return back(request, next, "denied");
  const code = request.nextUrl.searchParams.get("code")?.trim();
  const redirectUri = cloudflareRedirectUri(state.origin);
  if (!code || !redirectUri) return back(request, next, "failed");
  const exchanged = await exchangeCloudflareCode({
    code,
    redirectUri,
    codeVerifier: state.cv,
  });
  if (!exchanged.ok) {
    console.error("[cloudflare] token exchange", exchanged.error);
    return back(request, next, "failed");
  }
  try {
    const accountName = await labelForNewConnection(exchanged.token.accessToken);
    await saveCloudflareConnection(state.userId, exchanged.token, accountName);
  } catch (err) {
    console.error("[cloudflare] save connection", err);
    return back(request, next, "failed");
  }
  return back(request, next, "connected");
}
