import type { SupabaseClient, User } from "@supabase/supabase-js";
import { ensureInternalUserFromAuth } from "@/lib/auth/app-user";
import { applyNewsletterChoice } from "@/lib/newsletter";
import { safeNextPath } from "@/lib/sites/next-path";
import { serializeSessionCookie, signSessionCookie } from "@/lib/auth/signing";
import { getServiceSupabase } from "@/lib/supabase/service";

/**
 * Finishing a Supabase Auth sign-in. Whichever way the person got a session
 * (a 6-digit code, a magic link, a password, Google), the end is the same:
 * find or make their `users` row, drop the Supabase session cookies (the
 * signed `fr_session` cookie is the session), record the newsletter box and
 * send them on. Supabase Auth here is AI Studio Cloud's.
 */

export type AuthSignInErrorCode = "no_email" | "unverified_email";

export class AuthSignInError extends Error {
  readonly code: AuthSignInErrorCode;
  constructor(code: AuthSignInErrorCode, message?: string) {
    super(message ?? code);
    this.name = "AuthSignInError";
    this.code = code;
  }
}

/** Error strings the login form shows for each {@link AuthSignInErrorCode}. */
export const AUTH_SIGN_IN_ERROR_COPY: Record<AuthSignInErrorCode, string> = {
  no_email: "That account has no email address. Sign in with your email instead.",
  unverified_email: "Confirm your email address first, then sign in again.",
};

/** Pure: the `/login?error=…` query key for a failed sign-in. */
export function authErrorQueryCode(err: unknown): string {
  if (err instanceof AuthSignInError) return err.code;
  return "auth_failed";
}

/** Pure: the message a route returns for a sign-in failure. */
export function authSignInErrorMessage(err: unknown): string {
  if (err instanceof AuthSignInError) return AUTH_SIGN_IN_ERROR_COPY[err.code];
  return "Sign-in did not complete. Try again.";
}

export type SignInContext = {
  next?: string | null;
  site?: string | null;
  /** The newsletter box was ticked. */
  updates?: boolean;
};

/** Pure: the query string every auth route carries through to the callback. */
export function signInQuery(ctx: SignInContext): URLSearchParams {
  const params = new URLSearchParams();
  params.set("next", safeNextPath(ctx.next));
  if (ctx.site) params.set("site", ctx.site);
  if (ctx.updates) params.set("updates", "1");
  return params;
}

/** Pure: the absolute callback URL Supabase sends people (and links) back to. */
export function authCallbackUrl(origin: string, ctx: SignInContext): string {
  return `${origin}/api/auth/callback?${signInQuery(ctx)}`;
}

/** Pure: the `/login` URL for a failed callback, keeping the person's context. */
export function loginErrorPath(error: string, ctx: SignInContext): string {
  const params = signInQuery(ctx);
  params.set("error", error);
  return `/login?${params}`;
}

/** Pure: whether Supabase Auth vouches for this user's email address. */
export function authEmailVerified(
  user: Pick<User, "email_confirmed_at" | "app_metadata" | "user_metadata">,
): boolean {
  if (user.email_confirmed_at) return true;
  const provider = user.app_metadata?.provider;
  if (provider === "google") return user.user_metadata?.email_verified === true;
  return false;
}

/** Pure: a display name from the auth user's metadata, if any. */
export function authDisplayName(user: Pick<User, "user_metadata">): string | null {
  const meta = user.user_metadata ?? {};
  const name = meta.full_name ?? meta.name;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

export type CompletedSignIn = {
  internalUserId: string;
  created: boolean;
  /** `Set-Cookie` header value for the session. */
  cookie: string;
  /** Same-origin path to send the person to. */
  location: string;
};

/**
 * The SSR client holds a session after a successful exchange/verify. Reads
 * the user, links the `users` row, signs the Supabase session out locally and
 * returns the session cookie plus where to go.
 */
export async function completeSignIn(opts: {
  supabase: SupabaseClient;
  origin: string;
  next?: string | null;
  site?: string | null;
  updates?: boolean;
  /** Test seam. Defaults to the service-role client. */
  service?: SupabaseClient;
}): Promise<CompletedSignIn> {
  const { data, error } = await opts.supabase.auth.getUser();
  if (error || !data.user)
    throw new Error(`completeSignIn: getUser failed: ${error?.message ?? "no user"}`);
  const user = data.user;
  const email = user.email?.trim();
  if (!email) throw new AuthSignInError("no_email");
  if (!authEmailVerified(user)) throw new AuthSignInError("unverified_email");

  const service = opts.service ?? getServiceSupabase();
  const { internalUserId, created } = await ensureInternalUserFromAuth(service, {
    authUserId: user.id,
    email,
    name: authDisplayName(user),
  });
  await applyNewsletterChoice(service, {
    internalUserId,
    email,
    updates: opts.updates === true,
    created,
  });

  // Our own cookie is the session; the sb-* cookies would only be a second
  // identity to keep in step.
  try {
    await opts.supabase.auth.signOut({ scope: "local" });
  } catch (err) {
    console.warn("[auth] local signOut skipped", err);
  }

  return {
    internalUserId,
    created,
    cookie: serializeSessionCookie(signSessionCookie(internalUserId)),
    location: safeNextPath(opts.next),
  };
}
