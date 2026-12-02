/**
 * Which domain the app and its links live on. Everything that names the site's
 * domain reads these.
 *
 * Set them with secrets, not by editing this file:
 *   SITE_URL   your app's address, as connected in AI Studio (Publish → Add domain),
 *              e.g. https://links.example.com
 *   LINK_ZONE  optional: the domain free link names are made under
 *              (yourname.<LINK_ZONE>). Defaults to the SITE_URL's domain.
 *
 * The server reads the secrets; the root route (routes/__root.tsx) writes the same
 * values into the page as window.__FR_SITE__ before the app's scripts run, so code
 * in the browser sees them too. With neither set, the site is fredirect.com.
 */

const DEFAULT_DOMAIN = "fredirect.com";

/** "https://Links.Example.com/x" or "links.example.com" → "links.example.com"; "" if not a domain. */
export function siteDomainFrom(raw: string | undefined | null): string {
  let value = (raw ?? "").trim().toLowerCase();
  if (!value) return "";
  value = value
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "");
  value = value.replace(/\.$/, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value) ? value : "";
}

type SiteGlobal = { domain?: string; linkZone?: string };

function read(): { domain: string; linkZone: string } {
  const page =
    typeof window !== "undefined"
      ? (window as unknown as { __FR_SITE__?: SiteGlobal }).__FR_SITE__
      : undefined;
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  const domain = siteDomainFrom(page?.domain ?? env?.SITE_URL) || DEFAULT_DOMAIN;
  const linkZone = siteDomainFrom(page?.linkZone ?? env?.LINK_ZONE) || domain;
  return { domain, linkZone };
}

const site = read();

/** Your app's domain: the address you connect in AI Studio (Publish → Add domain). */
export const SITE_DOMAIN = site.domain;

/** Where the app is served. */
export const SITE_ORIGIN = `https://${SITE_DOMAIN}`;

/** Free link names are subdomains of this zone (yourname.<zone>). Usually SITE_DOMAIN. */
export const LINK_ZONE = site.linkZone;

/** The address forwarded domains redirect to: go.example.com/x → https://fwd.<zone>/go.example.com/x */
export const FORWARD_HOST = `fwd.${LINK_ZONE}`;

/** The script the root route puts in the page's head, so the browser reads the same values. */
export function siteGlobalScript(): string {
  // Both values passed siteDomainFrom, so they hold only a-z, 0-9, "-" and ".".
  return `window.__FR_SITE__=${JSON.stringify({ domain: SITE_DOMAIN, linkZone: LINK_ZONE })};`;
}
