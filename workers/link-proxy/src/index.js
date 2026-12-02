/**
 * fRedirect link proxy. Runs on your link zone (LINK_ZONE, by default APP_ORIGIN's domain) and
 * passes each request to the app (APP_ORIGIN), saying which link domain was
 * asked for. Two kinds of request:
 *
 *   https://name.<zone>/<path>               served as name.<zone>
 *   https://fwd.<zone>/go.example.com/<path> served as go.example.com
 *     (go.example.com's own DNS host redirects every path here)
 *   https://go.example.com/<path>            served as go.example.com
 *     (SaaS mode: a Cloudflare for SaaS custom hostname on your zone)
 *
 * The app trusts the x-fr-* headers only with LINK_PROXY_SECRET (src/lib/link-proxy.ts).
 */

/** The link domain and app path for a request, or null to leave it alone. */
export function route(url, forwardHost) {
  const host = url.hostname.toLowerCase();
  if (host === forwardHost) {
    const [, first = "", ...rest] = url.pathname.split("/");
    const domain = decodeURIComponent(first).toLowerCase();
    // Paths with no domain (such as /api/... or /assets/...) are the app's own.
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain))
      return { linkHost: host, path: url.pathname, prefix: "" };
    return { linkHost: domain, path: `/${rest.join("/")}`, prefix: `/${domain}` };
  }
  return { linkHost: host, path: url.pathname, prefix: "" };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();
    if (!env.APP_ORIGIN || !env.LINK_PROXY_SECRET)
      return new Response("Link proxy is not configured", { status: 503 });
    // LINK_ZONE and FORWARD_HOST default to the app's own domain (deploy.mjs sets them only when they differ).
    const ZONE = (env.LINK_ZONE || new URL(env.APP_ORIGIN).hostname).toLowerCase();
    if (host === `www.${ZONE}`)
      return Response.redirect(`https://${ZONE}${url.pathname}${url.search}`, 301);

    const { linkHost, path, prefix } = route(url, env.FORWARD_HOST || `fwd.${ZONE}`);
    const origin = new URL(env.APP_ORIGIN);
    const target = new URL(`${path}${url.search}`, origin);

    const headers = new Headers(request.headers);
    headers.set("x-fr-host", linkHost);
    headers.set("x-fr-ip", request.headers.get("cf-connecting-ip") ?? "");
    headers.set("x-fr-country", request.cf?.country ?? "");
    headers.set("x-fr-proxy", env.LINK_PROXY_SECRET);
    headers.delete("host");

    const response = await fetch(target, {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      redirect: "manual",
    });

    const out = new Response(response.body, response);
    // Lets the app's Check DNS see that a domain reaches this Worker (SaaS mode).
    out.headers.set("x-fredirect", "link-proxy");
    // Keep redirects on the address the visitor used.
    const location = response.headers.get("location");
    if (!location) return out;
    let next = location;
    if (location.startsWith(origin.origin)) next = location.slice(origin.origin.length) || "/";
    if (prefix && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/api/"))
      next = `${prefix}${next}`;
    if (next !== location) out.headers.set("location", next);
    return out;
  },
};
