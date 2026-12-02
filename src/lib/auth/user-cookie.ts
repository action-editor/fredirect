import { cookies } from "@/compat/next-headers";
import { readSessionCookie, SESSION_COOKIE } from "@/lib/auth/signing";

export async function getCookieUserId(): Promise<string | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE)?.value;
  return readSessionCookie(raw);
}
