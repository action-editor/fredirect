import { isAuthApiError } from "@supabase/supabase-js";
import type { NextRequest } from "@/compat/next-server";
import { cookies } from "@/compat/next-headers";
import { authSignInErrorMessage, type SignInContext } from "@/lib/auth/app";
import { normalizeAuthEmail } from "@/lib/auth/app-user";
import { updatesFlag } from "@/lib/newsletter";
import { safeNextPath } from "@/lib/sites/next-path";

/**
 * What the Supabase Auth route handlers share: the JSON body, the sign-in
 * context (`next`, `site`, `updates`) from a body or a query string, and the
 * response headers that set the app cookie and drop any `sb-*` cookies the
 * SSR client may have left behind.
 */

export const MIN_PASSWORD_LENGTH = 8;

export type AuthBody = {
  mode?: unknown;
  email?: unknown;
  password?: unknown;
  token?: unknown;
  next?: unknown;
  updates?: unknown;
  site?: unknown;
};

export async function readAuthBody(request: Request): Promise<AuthBody> {
  try {
    const body = (await request.json()) as unknown;
    return body && typeof body === "object" ? (body as AuthBody) : {};
  } catch {
    return {};
  }
}

/** Pure: `site` kept only when it is a short slug (action-editor, fredirect). */
export function siteSlug(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const slug = value.trim();
  return /^[a-z0-9-]{1,32}$/i.test(slug) ? slug : null;
}

export function contextFromBody(body: AuthBody): SignInContext {
  return {
    next: safeNextPath(typeof body.next === "string" ? body.next : null),
    site: siteSlug(body.site),
    updates: updatesFlag(body.updates),
  };
}

export function contextFromQuery(params: URLSearchParams): SignInContext {
  return {
    next: safeNextPath(params.get("next")),
    site: siteSlug(params.get("site")),
    updates: updatesFlag(params.get("updates")),
  };
}

export function bodyEmail(body: AuthBody): string {
  return normalizeAuthEmail(typeof body.email === "string" ? body.email : "");
}

/** Pure: a loose shape check so we never send junk to Supabase. */
export function looksLikeEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

export function json(status: number, body: Record<string, unknown>, headers?: Headers): Response {
  const h = headers ?? new Headers();
  h.set("Content-Type", "application/json; charset=utf-8");
  h.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(body), { status, headers: h });
}

/** `Set-Cookie` values that drop every Supabase cookie still in the jar. */
export async function clearSupabaseCookieHeaders(): Promise<string[]> {
  const jar = await cookies();
  return jar
    .getAll()
    .filter((c) => c.name.startsWith("sb-") && c.value !== "")
    .map((c) => `${c.name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
}

/** Headers for a finished sign-in: the app cookie set, Supabase's cleared. */
export async function sessionHeaders(
  cookie: string,
  extra?: Record<string, string>,
): Promise<Headers> {
  const headers = new Headers(extra);
  headers.append("Set-Cookie", cookie);
  for (const clear of await clearSupabaseCookieHeaders()) headers.append("Set-Cookie", clear);
  return headers;
}

/** Pure: Supabase's email send rate limit. */
export function isRateLimited(error: unknown): boolean {
  if (!isAuthApiError(error)) return false;
  if (error.status === 429) return true;
  return /rate limit/i.test(error.message);
}

/** Pure: the credentials were wrong, not the service. */
export function isBadCredentials(error: unknown): boolean {
  if (!isAuthApiError(error)) return false;
  return error.code === "invalid_credentials" || error.status === 400;
}

export function isEmailNotConfirmed(error: unknown): boolean {
  return isAuthApiError(error) && error.code === "email_not_confirmed";
}

/** A thrown {@link AuthSignInError} or anything else, as a JSON error response. */
export function signInFailure(err: unknown): Response {
  console.warn("[app-auth] sign-in failed", err);
  return json(400, { error: authSignInErrorMessage(err) });
}

export function originOf(request: NextRequest): string {
  return request.nextUrl.origin;
}
