/**
 * The home page (lib/home.html) with the site's settings applied: its domain,
 * name, logo, accent colour and recommended links (lib/site-settings.ts).
 * The document is written for the defaults; this swaps them out. Server only.
 */
import homeHtml from "@/lib/home.html?raw";
import { DEFAULT_ACCENT, DEFAULT_LINKS, type SiteBrand } from "@/lib/site-settings";

const DEFAULT_NAME_HTML = "f(Redirect)";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Pure: the home page for these settings. */
export function renderHomePage(site: SiteBrand): string {
  let html = homeHtml;

  // The site's own domain wherever the page names fredirect.com.
  html = html.replace(/fredirect\.com/g, site.domain);

  // Recommended links: each default address becomes the site's.
  for (const key of Object.keys(DEFAULT_LINKS) as (keyof typeof DEFAULT_LINKS)[]) {
    const from = DEFAULT_LINKS[key];
    const to = site.links[key];
    if (from === to) continue;
    html = html.split(from).join(escapeHtml(to));
    if (key === "exampleOffer") {
      let host = to;
      try {
        host = new URL(to).hostname.replace(/^www\./, "");
      } catch {
        // keep the address as typed
      }
      const name = escapeHtml(host);
      html = html
        .replace("<strong>Action Editor</strong>", `<strong>${name}</strong>`)
        .replace('title="Action Editor"', `title="${name}"`)
        .replace("The frame is actioneditor.com.", `The frame is ${name}.`);
    }
  }

  if (site.accentColor !== DEFAULT_ACCENT) {
    html = html.replace(/--cyan: #[0-9a-fA-F]{6};/, `--cyan: ${site.accentColor};`);
  }

  if (!site.defaultMark) {
    const name = escapeHtml(site.siteName);
    const logo = site.logoUrl
      ? `<img src="${escapeHtml(site.logoUrl)}" alt="" style="height:2.5rem;width:auto;border-radius:0.5rem">`
      : "";
    // Header: the logo in place of the f(r) mark.
    html = html.replace(/<div class="mark">[\s\S]*?<\/div>/, logo);
    // Hero: the name, without the f(Redirect) animation (its script finds no #nameplay and stops).
    html = html.replace(
      /<div class="nameplay" id="nameplay"[\s\S]*?<div class="live" id="name-live" hidden><\/div>\s*<\/div>/,
      `<div class="nameplay"><p class="still">${name}</p></div>`,
    );
    html = html.split(DEFAULT_NAME_HTML).join(name);
    if (site.logoUrl) {
      html = html.replace(
        /<link rel="icon" href="[^"]*" type="image\/svg\+xml">/,
        `<link rel="icon" href="${escapeHtml(site.logoUrl)}">`,
      );
    }
  }

  return html;
}

let cached: { key: string; html: string } | null = null;

/** The same, kept while the settings stay the same. */
export function homePageFor(site: SiteBrand): string {
  const key = JSON.stringify(site);
  if (cached?.key === key) return cached.html;
  const html = renderHomePage(site);
  cached = { key, html };
  return html;
}
