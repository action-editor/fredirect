import { cookies } from "@/compat/next-headers";
import type { NextRequest } from "@/compat/next-server";
import { isAppAdmin } from "@/lib/auth/admin";
import { readSessionCookie, SESSION_COOKIE } from "@/lib/auth/signing";
import { getServiceSupabase } from "@/lib/supabase/service";

/**
 * The signed-in account for an app API route or server action: the signed
 * session cookie names the `users` row, and the row must still exist.
 */
async function sessionUser(
  cookieValue: string | undefined,
): Promise<{ id: string; isAdmin: boolean } | null> {
  const internalUserId = readSessionCookie(cookieValue);
  if (!internalUserId) return null;
  const { data: user } = await getServiceSupabase()
    .from("users")
    .select("id, email")
    .eq("id", internalUserId)
    .maybeSingle();
  if (!user) return null;
  return {
    id: user.id as string,
    isAdmin: isAppAdmin(user as { email?: string | null }),
  };
}

/** For app API routes: the account, or a 401 to return. */
export async function getSessionUserForRequest(
  request: NextRequest,
): Promise<
  { ok: true; internalUserId: string; isAdmin: boolean } | { ok: false; response: Response }
> {
  const user = await sessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user)
    return { ok: false, response: Response.json({ error: "Unauthorized" }, { status: 401 }) };
  return { ok: true, internalUserId: user.id, isAdmin: user.isAdmin };
}

/**
 * The signed-in account when it is a site admin (an `ADMIN_EMAILS` address),
 * else null. For the site settings page and its API.
 */
export async function getSessionOwner(): Promise<{ internalUserId: string } | null> {
  const internalUserId = readSessionCookie((await cookies()).get(SESSION_COOKIE)?.value);
  if (!internalUserId) return null;
  const { data: user } = await getServiceSupabase()
    .from("users")
    .select("id, email")
    .eq("id", internalUserId)
    .maybeSingle();
  if (!user || !isAppAdmin(user as { email?: string | null })) return null;
  return { internalUserId: user.id as string };
}

/** For server actions: the account, or throws "Unauthorized". */
export async function requireSessionActionUser(): Promise<{ internalUserId: string }> {
  const user = await sessionUser((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) throw new Error("Unauthorized");
  return { internalUserId: user.id };
}
