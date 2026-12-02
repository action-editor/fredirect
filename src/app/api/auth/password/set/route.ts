import type { NextRequest } from "@/compat/next-server";
import { json, MIN_PASSWORD_LENGTH, readAuthBody } from "@/lib/auth/app-route";
import { getServiceSupabase } from "@/lib/supabase/service";
import { getCookieUserId } from "@/lib/auth/user-cookie";

/**
 * POST /api/auth/password/set { password }
 *
 * Someone signed in (by code, link or Google) adds or changes a password for
 * next time. Authorised by the app cookie; the auth user comes from `users`.
 */
export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<Response> {
  const userId = await getCookieUserId();
  if (!userId) return json(401, { error: "Sign in first." });
  const body = await readAuthBody(request);
  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < MIN_PASSWORD_LENGTH) {
    return json(400, { error: `Use a password of at least ${MIN_PASSWORD_LENGTH} characters.` });
  }
  const service = getServiceSupabase();
  const { data, error } = await service
    .from("users")
    .select("auth_user_id")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    console.error("[app-auth] users lookup failed", error.message);
    return json(500, { error: "We could not look up your account." });
  }
  const authUserId = (data?.auth_user_id as string | null | undefined) ?? null;
  if (!authUserId) return json(400, { error: "This account did not sign in with email." });
  const { error: updateError } = await service.auth.admin.updateUserById(authUserId, { password });
  if (updateError) {
    console.warn("[app-auth] password set failed", updateError.message);
    return json(400, { error: updateError.message || "That password was not accepted." });
  }
  return json(200, { ok: true });
}
