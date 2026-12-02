import type { NextRequest } from "@/compat/next-server";
import { authCallbackUrl } from "@/lib/auth/app";
import {
  bodyEmail,
  contextFromBody,
  isRateLimited,
  json,
  looksLikeEmail,
  originOf,
  readAuthBody,
} from "@/lib/auth/app-route";
import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/auth/otp/send { email, next?, updates?, site? }
 *
 * Emails a 6-digit code (and a magic link to /api/auth/callback). New
 * addresses become auth users here; the `users` row is made on verify.
 */
export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<Response> {
  const body = await readAuthBody(request);
  const email = bodyEmail(body);
  if (!looksLikeEmail(email)) return json(400, { error: "Enter a valid email address." });
  const ctx = contextFromBody(body);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: authCallbackUrl(originOf(request), ctx),
    },
  });
  if (error) {
    if (isRateLimited(error)) {
      return json(429, { error: "Please wait a minute before requesting another code." });
    }
    console.warn("[app-auth] otp send failed", error.message);
    return json(400, { error: "We could not send a code to that address. Try again." });
  }
  return json(200, { ok: true });
}
