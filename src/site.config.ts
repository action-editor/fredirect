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
 * in the browser sees them too.
 *
 * Without SITE_URL, the site uses the address it was opened at, but only AI Studio's
 * <project>.vibepreview.app or localhost: lib/site-gate.ts keeps the first request's
 * host in globalThis.__FR_SITE_HOST__ before this file loads, and shows a setup page
 * on any other domain.
 */

/** Only seen when nothing above is set, e.g. while building. */
const PLACEHOLDER_DOMAIN = "example.com";

function isLocal(domain: string): boolean {
  return domain === "localhost" || domain === "127.0.0.1";
}

/** "https://Links.Example.com/x" or "links.example.com" → "links.example.com"; "" if not a domain. */
export function siteDomainFrom(raw: string | undefined | null): string {
  let value = (raw ?? "").trim().toLowerCase();
  if (!value) return "";
  value = value
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "");
  value = value.replace(/\.$/, "");
  if (isLocal(value)) return value;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value) ? value : "";
}

type SiteGlobal = { domain?: string; origin?: string; linkZone?: string };

function read(): { domain: string; origin: string; linkZone: string } {
  const page =
    typeof window !== "undefined"
      ? (window as unknown as { __FR_SITE__?: SiteGlobal }).__FR_SITE__
      : undefined;
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  if (page?.domain && page.origin) {
    return { domain: page.domain, origin: page.origin, linkZone: page.linkZone || page.domain };
  }
  // The address this server was first opened at (lib/site-gate.ts), with its port on localhost.
  const learned = (globalThis as { __FR_SITE_HOST__?: string }).__FR_SITE_HOST__;
  const domain = siteDomainFrom(env?.SITE_URL) || siteDomainFrom(learned) || PLACEHOLDER_DOMAIN;
  const origin = isLocal(domain) && learned ? `http://${learned}` : `https://${domain}`;
  const linkZone = siteDomainFrom(env?.LINK_ZONE) || domain;
  return { domain, origin, linkZone };
}

const site = read();

/** Your app's domain: the address you connect in AI Studio (Publish → Add domain). */
export const SITE_DOMAIN = site.domain;

/** Where the app is served. */
export const SITE_ORIGIN = site.origin;

/** Free link names are subdomains of this zone (yourname.<zone>). Usually SITE_DOMAIN. */
export const LINK_ZONE = site.linkZone;

/** The address forwarded domains redirect to: go.example.com/x → https://fwd.<zone>/go.example.com/x */
export const FORWARD_HOST = `fwd.${LINK_ZONE}`;

/** The script the root route puts in the page's head, so the browser reads the same values. */
export function siteGlobalScript(): string {
  // Domains passed siteDomainFrom (a-z, 0-9, "-", "."); the origin adds only a scheme and port.
  const value = { domain: SITE_DOMAIN, origin: SITE_ORIGIN, linkZone: LINK_ZONE };
  return `window.__FR_SITE__=${JSON.stringify(value).replace(/</g, "\\u003c")};`;
}
