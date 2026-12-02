/**
 * Before any page or API runs (src/server.ts): which address is this site?
 *
 * - The SITE_URL secret, when it is set (src/site.config.ts reads it).
 * - Without it, on AI Studio's own <project>.vibepreview.app address or on
 *   localhost, that address: the first request's host is kept in
 *   globalThis.__FR_SITE_HOST__ before the app's modules load, and
 *   site.config.ts uses it. A new copy works before its domain is connected.
 * - Without it, on any other domain: a page saying which secret to add,
 *   because links, postbacks and the MCP address would otherwise name the
 *   wrong site.
 *
 * Imports nothing from the app, so it runs before site.config.ts is evaluated.
 */

type SiteHostGlobal = { __FR_SITE_HOST__?: string };

function validSiteUrl(raw: string): boolean {
  const value = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value);
}

/** AI Studio's preview address, or this computer. */
export function isAutomaticSiteHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h.endsWith(".vibepreview.app") || h === "localhost" || h === "127.0.0.1";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function setupResponse(request: Request, reason: "missing" | "invalid"): Response {
  const url = new URL(request.url);
  const suggested = `https://${url.hostname}`;
  const problem =
    reason === "missing"
      ? "The <code>SITE_URL</code> secret is not set."
      : "The <code>SITE_URL</code> secret is not a web address.";
  const message = `${reason === "missing" ? "SITE_URL is not set" : "SITE_URL is not a web address"}. Add the secret SITE_URL = ${suggested} in AI Studio (More, Cloud, Secrets).`;
  if (url.pathname.startsWith("/api/")) {
    return Response.json({ error: message }, { status: 503 });
  }
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Finish setting up this site</title><meta name="robots" content="noindex">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#111;color:#eee;font:16px/1.6 system-ui,sans-serif;padding:16px}main{max-width:560px}code{background:#222;padding:2px 6px;border-radius:4px}h1{font-size:22px}ol{padding-left:20px}</style>
</head><body><main>
<h1>Finish setting up this site</h1>
<p>${problem} The site needs its own address to make links, postbacks, invites and the MCP connector.</p>
<ol>
<li>In AI Studio, open <strong>More → Cloud → Secrets</strong>.</li>
<li>Add the secret <code>SITE_URL</code> with the value <code>${escapeHtml(suggested)}</code> (or this site's address, if that is a different one).</li>
<li>Reload this page. If it still shows, press <strong>Publish → Update</strong> in AI Studio.</li>
</ol>
</main></body></html>`;
  return new Response(html, {
    status: 503,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

/** A setup page when this site has no address to use; null to carry on. */
export function siteGate(request: Request): Response | null {
  const configured = process.env.SITE_URL?.trim();
  if (configured) return validSiteUrl(configured) ? null : setupResponse(request, "invalid");
  const url = new URL(request.url);
  if (isAutomaticSiteHost(url.hostname)) {
    const store = globalThis as SiteHostGlobal;
    store.__FR_SITE_HOST__ ??= url.host.toLowerCase();
    return null;
  }
  return setupResponse(request, "missing");
}
