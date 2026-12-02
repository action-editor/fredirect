/**
 * Where short links are served, with nothing but Cloudflare in front of the app:
 *
 * - `name.fredirect.com`: a free subdomain anyone can claim. A proxied wildcard
 *   record `*.fredirect.com` and the Worker in workers/link-proxy pass every
 *   request to this app, telling it which domain was asked for (src/server.ts).
 *   Claiming one writes no DNS, so there is no limit.
 * - Any other domain is forwarded: its own DNS host redirects
 *   `https://go.example.com/<path>?<query>` to
 *   `https://fwd.fredirect.com/go.example.com/<path>?<query>`, and the Worker
 *   serves that as go.example.com. For a zone in a connected Cloudflare account
 *   the app writes the redirect rule itself (integrations/cloudflare/forward.ts).
 */

export type DnsRecord = { type: string; name: string; value: string };

export { FORWARD_HOST, LINK_ZONE } from "@/site.config";
import { FORWARD_HOST, LINK_ZONE } from "@/site.config";

/** Subdomains of the link zone nobody can claim. */
const RESERVED_LABELS = new Set([
  "www",
  "fwd",
  "links",
  "app",
  "api",
  "admin",
  "mail",
  "email",
  "smtp",
  "imap",
  "pop",
  "ftp",
  "ns1",
  "ns2",
  "dns",
  "cdn",
  "static",
  "assets",
  "help",
  "support",
  "status",
  "docs",
  "blog",
  "dev",
  "staging",
  "test",
  "preview",
  "auth",
  "login",
  "account",
  "billing",
  "invite",
  "go",
  "domain",
  "new",
  "l",
  "s",
  "link",
]);

/** Pure: whether a hostname is a subdomain of the link zone. */
export function isLinkZoneHost(hostname: string): boolean {
  return hostname.toLowerCase().endsWith(`.${LINK_ZONE}`);
}

/**
 * Pure: why a subdomain of the link zone cannot be claimed, or null when it
 * can. The install's admins (ADMIN_EMAILS) may take reserved names.
 */
export function linkZoneHostProblem(
  hostname: string,
  opts: { allowReserved?: boolean } = {},
): string | null {
  const label = hostname.toLowerCase().slice(0, -(LINK_ZONE.length + 1));
  if (label.includes("."))
    return `Use one word before .${LINK_ZONE}, such as yourname.${LINK_ZONE}`;
  if (!/^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/.test(label))
    return "Use 3 to 32 letters, numbers or hyphens, not starting or ending with a hyphen";
  if (RESERVED_LABELS.has(label) && !opts.allowReserved)
    return `${hostname} is reserved for this site's admins. Pick another name.`;
  return null;
}

/** Pure: the address a forwarded domain sends visitors to (path and query are appended). */
export function forwardTarget(hostname: string): string {
  return `https://${FORWARD_HOST}/${hostname.toLowerCase()}`;
}

/** Pure: what to set up by hand where a domain's DNS is not in a connected Cloudflare account. */
export function forwardInstructions(hostname: string): DnsRecord[] {
  return [
    {
      type: "Redirect",
      name: hostname,
      value: `${forwardTarget(hostname)}/<path>, keeping the path and query string (302)`,
    },
  ];
}

/**
 * Whether the domain reaches fRedirect: asks it for a made-up path and checks
 * that it redirects to the forward host, or that the link Worker answered.
 * Works whichever DNS host set it up.
 */
export async function domainForwards(hostname: string): Promise<boolean> {
  const probe = `/fr-check-${Date.now().toString(36)}`;
  const expected = `${forwardTarget(hostname)}${probe}`;
  for (const scheme of ["https", "http"]) {
    try {
      const res = await fetch(`${scheme}://${hostname}${probe}?fr=1`, {
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
      });
      // Served by the link Worker directly (SaaS mode, or a DNS host that proxies).
      if (res.headers.get("x-fredirect") === "link-proxy") return true;
      const location = res.headers.get("location") ?? "";
      if (
        res.status >= 300 &&
        res.status < 400 &&
        location.toLowerCase().startsWith(expected.toLowerCase())
      )
        return true;
    } catch {
      // try the next scheme
    }
  }
  return false;
}
