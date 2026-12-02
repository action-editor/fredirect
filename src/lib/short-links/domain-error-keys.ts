/**
 * The English errors `domain-access.ts` returns, keyed for translation.
 * The library stays English (API routes and MCP tools read it); pages that
 * show one look it up here and translate it with
 * `appPages.domainErrors.<key>`. Unknown text has no key and is shown as is.
 */
const DOMAIN_ERROR_KEYS: Record<string, string> = {
  "Enter a domain or subdomain such as go.example.com": "enterDomain",
  "That domain is in another Cloudflare account. Ask them for an invite.": "otherCloudflareAccount",
  "That domain is already added": "alreadyAdded",
  "Could not publish DNS in Cloudflare": "publishDnsFailed",
  "Domain not found": "domainNotFound",
  "Only the domain owner can invite": "onlyDomainOwner",
  "Link not found": "linkNotFound",
  "Only the link owner or the domain owner can invite": "onlyLinkOrDomainOwner",
  "Invite not found": "inviteNotFound",
  "Connect Cloudflare before sharing it": "connectCloudflareFirst",
  "Invite has been revoked": "inviteRevoked",
  "Invite has already been used": "inviteUsed",
  "Invite has expired": "inviteExpired",
  "Cloudflare account not found": "cloudflareAccountNotFound",
};

export function domainErrorKey(message: string): string | null {
  return DOMAIN_ERROR_KEYS[message] ?? null;
}

/** Translates a known domain error with `t` (scoped to `appPages.domainErrors`). */
export function translateDomainError(message: string, t: (key: never) => string): string {
  const key = domainErrorKey(message);
  return key ? t(key as never) : message;
}
