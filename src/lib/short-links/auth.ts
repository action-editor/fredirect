import type { NextRequest } from "@/compat/next-server";
import { readSessionCookie, SESSION_COOKIE } from "@/lib/auth/signing";
import { getUserForApiKey } from "@/lib/mcp/api-key";
import { shortLinkSession } from "@/lib/short-links/product-access";
import { getSessionUserForRequest } from "@/lib/auth/session";

/**
 * Who is asking. Every link route lists and edits by this person alone: their
 * own links and domains plus what a share, a domain invite or a zone invite
 * grants them (lib/short-links/store.ts, domain-access.ts). There is no
 * workspace scope any more: it listed every link filed on the one install.
 */
export type LinkAuth = { ok: true; userId: string } | { ok: false; response: Response };

export async function authorizeLinks(request: NextRequest): Promise<LinkAuth> {
  const apiUser = await getUserForApiKey(request);
  if (apiUser) return { ok: true, userId: apiUser.userId };
  // The app's members: the signed session cookie, as on every
  // editor route.
  const member = await getSessionUserForRequest(request);
  if (member.ok) return { ok: true, userId: member.internalUserId };
  // f(Redirect) accounts: the signed cookie and the link plan.
  const internalUserId = readSessionCookie(request.cookies.get(SESSION_COOKIE)?.value);
  if (!internalUserId) return { ok: false, response: member.response };
  const session = await shortLinkSession(internalUserId);
  if (!session.allowed) {
    return {
      ok: false,
      response: Response.json({ error: "Forbidden" }, { status: 403 }),
    };
  }
  return { ok: true, userId: internalUserId };
}
