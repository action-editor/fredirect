/**
 * The one place to change when you run your own copy of fRedirect.
 * Everything that says which domain the app and its links live on reads these.
 * The link Worker has its own copy: LINK_ZONE in workers/link-proxy/wrangler.toml.
 */

/** Your app's domain: the address you connect in AI Studio (Publish → Add domain). */
export const SITE_DOMAIN = "fredirect.com";

/** Where the app is served. */
export const SITE_ORIGIN = `https://${SITE_DOMAIN}`;

/** Free link names are subdomains of this zone (yourname.fredirect.com). Usually SITE_DOMAIN. */
export const LINK_ZONE = SITE_DOMAIN;

/** The address forwarded domains redirect to: go.example.com/x → https://fwd.<zone>/go.example.com/x */
export const FORWARD_HOST = `fwd.${LINK_ZONE}`;
