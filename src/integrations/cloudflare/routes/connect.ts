/** GET /api/auth/cloudflare: starts the Cloudflare OAuth sign-in (PKCE) for the person's short-link account. */
import { cookies } from "@/compat/next-headers";
import type { NextRequest } from "@/compat/next-server";
import {
  cloudflareAuthorizeUrl,
  cloudflareCodeVerifier,
  cloudflareConfigured,
  cloudflareRedirectUri,
} from "../oauth";
import { safeNextPath } from "@/lib/sites/next-path";
import { isFredirectSurface } from "@/lib/sites/fredirect-host";
import { readSessionCookie, signState, SESSION_COOKIE } from "@/lib/auth/signing";
import { shortLinkSession } from "@/lib/short-links/product-access";

function loginRedirect(request: NextRequest, next: string): Response {
  const login = new URL("/login", request.url);
  login.searchParams.set("next", next);
  const site = new URL(next, request.url).searchParams.get("site");
  if (isFredirectSurface(request.headers.get("host") ?? "", site)) {
    login.searchParams.set("site", "fredirect");
  }
  return Response.redirect(login);
}

export async function GET(request: NextRequest) {
  const next = safeNextPath(request.nextUrl.searchParams.get("next"), "/app");
  const jar = await cookies();
  const userId = readSessionCookie(jar.get(SESSION_COOKIE)?.value);
  if (!userId)
    return loginRedirect(request, `${request.nextUrl.pathname}${request.nextUrl.search}`);
  const session = await shortLinkSession(userId);
  if (!session.allowed) {
    const denied = new URL(next, request.url);
    denied.searchParams.set("cloudflare", "forbidden");
    return Response.redirect(denied);
  }
  if (!cloudflareConfigured()) {
    const back = new URL(next, request.url);
    back.searchParams.set("cloudflare", "unconfigured");
    return Response.redirect(back);
  }
  const redirectUri = cloudflareRedirectUri(request.nextUrl.origin);
  if (!redirectUri) {
    const back = new URL(next, request.url);
    back.searchParams.set("cloudflare", "failed");
    return Response.redirect(back);
  }
  const { verifier, challenge } = cloudflareCodeVerifier();
  const state = signState({
    kind: "cloudflare",
    userId,
    cv: verifier,
    next,
    origin: request.nextUrl.origin,
    ts: Date.now(),
  });
  return Response.redirect(cloudflareAuthorizeUrl({ redirectUri, state, challenge }));
}
