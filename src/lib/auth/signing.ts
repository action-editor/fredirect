import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed values: the session cookie, OAuth `state` round-trips and the
 * visitor-expiry cookies on short links. All are keyed on `SESSION_SECRET`
 * (an AI Studio Cloud secret), so nothing here can be forged in a browser.
 * Format: base64url(json).base64url(hmac-sha256).
 */

function secret(): string | null {
  const value = process.env.SESSION_SECRET?.trim();
  return value ? value : null;
}

/** HMAC-sign a JSON-serializable value. Throws when SESSION_SECRET is not set. */
export function signState(data: unknown): string {
  const key = secret();
  if (!key) throw new Error("SESSION_SECRET is required");
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  const sig = createHmac("sha256", key).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

/** The value inside a signed string, or null on any mismatch (bad signature, no secret, malformed). */
export function verifyState<T = unknown>(signed: string | null | undefined): T | null {
  if (!signed) return null;
  const key = secret();
  if (!key) return null;
  const [payload, sig] = signed.split(".");
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", key).update(payload).digest("base64url");
  const sigBuf = Buffer.from(sig, "base64url");
  const expectedBuf = Buffer.from(expected, "base64url");
  if (sigBuf.length !== expectedBuf.length) return null;
  try {
    if (!timingSafeEqual(sigBuf, expectedBuf)) return null;
    return JSON.parse(Buffer.from(payload, "base64url").toString()) as T;
  } catch {
    return null;
  }
}

/** The HTTP-only session cookie: which account is signed in in this browser. */
export const SESSION_COOKIE = "fr_session";

/** 30 days. */
export const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export type SessionCookiePayload = {
  userId: string;
  /** Epoch ms at which this cookie should be considered expired. */
  exp: number;
};

/** The account id signed into a cookie value. */
export function signSessionCookie(userId: string): string {
  return signState({
    userId,
    exp: Date.now() + SESSION_COOKIE_MAX_AGE * 1000,
  } satisfies SessionCookiePayload);
}

/** The account id in a cookie value, or null when it is missing, forged or expired. */
export function readSessionCookie(value: string | null | undefined): string | null {
  const data = verifyState<SessionCookiePayload>(value);
  if (!data || !data.userId) return null;
  if (data.exp && Date.now() > data.exp) return null;
  return data.userId;
}

/** A `Set-Cookie` header value for the session cookie. First-party only: fRedirect is never framed. */
export function serializeSessionCookie(value: string, options: { maxAge?: number } = {}): string {
  const maxAge = options.maxAge ?? SESSION_COOKIE_MAX_AGE;
  return [
    `${SESSION_COOKIE}=${value}`,
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ].join("; ");
}

/** `Set-Cookie` header values that clear the session. */
export function clearSessionCookieHeaders(): string[] {
  return [serializeSessionCookie("", { maxAge: 0 })];
}
