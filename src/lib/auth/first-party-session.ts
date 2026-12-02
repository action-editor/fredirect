import { cookies } from "@/compat/next-headers";
import { readSessionCookie, SESSION_COOKIE } from "@/lib/auth/signing";

/** True when this browser has a good session cookie. */
export async function hasFirstPartySession(): Promise<boolean> {
  const jar = await cookies();
  return Boolean(readSessionCookie(jar.get(SESSION_COOKIE)?.value));
}

/** `users.id` from the session cookie, or null. */
export async function readFirstPartyInternalUserId(): Promise<string | null> {
  const jar = await cookies();
  return readSessionCookie(jar.get(SESSION_COOKIE)?.value);
}
