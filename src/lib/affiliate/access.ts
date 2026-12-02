import type { NextRequest } from "@/compat/next-server";
import { authorizeLinks, type LinkAuth } from "@/lib/short-links/auth";

export type AffiliateAuth = LinkAuth;

/**
 * Affiliate programs belong to the person who made them, in the editor and on
 * f(Redirect) alike: the same sign-in as the link routes. There is no workspace
 * scope: programs filed on the one install were open to everyone.
 */
export function authorizeAffiliate(request: NextRequest): Promise<AffiliateAuth> {
  return authorizeLinks(request);
}
