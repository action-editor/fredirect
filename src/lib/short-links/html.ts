import {
  DEFAULT_PAGE_THEME,
  type PageChrome,
  type PageTheme,
  pageChrome,
} from "@/lib/short-links/page-theme";
import { STANDALONE_FONT, STANDALONE_RADIUS } from "@/lib/theme/standalone-page";
import { pixelMarkup } from "@/lib/short-links/pixels";
import { frameUrls, type PixelInput } from "@/lib/short-links/rules";
import { socialFromRow, socialStrip } from "@/lib/short-links/social";
import type { LinkItem, PublicLink } from "@/lib/short-links/store";

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function js(value: string): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function statusPage(title: string, message: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head><body style="font-family:${STANDALONE_FONT};margin:0;min-height:100vh;display:grid;place-items:center;background:${DEFAULT_PAGE_THEME.background};color:${DEFAULT_PAGE_THEME.text}"><main style="max-width:28rem;padding:2rem;text-align:center"><h1 style="font-size:1.25rem">${esc(title)}</h1><p>${esc(message)}</p></main></body></html>`;
}

export function passwordPage(slug: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Password</title></head><body style="font-family:${STANDALONE_FONT};margin:0;min-height:100vh;display:grid;place-items:center;background:${DEFAULT_PAGE_THEME.background};color:${DEFAULT_PAGE_THEME.text}"><form method="post" action="${slug ? `/${esc(slug)}` : "/"}" style="display:flex;flex-direction:column;gap:.75rem;width:min(100%,20rem);padding:1rem"><label for="password">Password</label><input id="password" name="password" type="password" required autocomplete="current-password" style="padding:.6rem;border-radius:${STANDALONE_RADIUS.field};border:1px solid ${DEFAULT_PAGE_THEME.border};background:${DEFAULT_PAGE_THEME.card};color:inherit"><button type="submit" style="padding:.6rem;border:0;border-radius:${STANDALONE_RADIUS.field};background:${DEFAULT_PAGE_THEME.button};color:${DEFAULT_PAGE_THEME.buttonText}">Continue</button></form></body></html>`;
}

function cardHtml(item: LinkItem, mergedByUrl: Map<string, string>, chrome: PageChrome): string {
  const media = [
    item.imageUrl
      ? `<img src="${esc(item.imageUrl)}" alt="" style="width:100%;border-radius:.75rem;max-height:220px;object-fit:cover">`
      : "",
    item.videoUrl
      ? `<video src="${esc(item.videoUrl)}" controls playsinline style="width:100%;border-radius:.75rem;max-height:240px"></video>`
      : "",
  ].join("");
  const title = item.title ? `<strong>${esc(item.title)}</strong>` : "";
  const body = item.body
    ? `<p style="margin:.35rem 0 0;color:${chrome.muted}">${esc(item.body)}</p>`
    : "";
  const cardStyle = `padding:1rem;border:1px solid ${chrome.border};border-radius:1rem;background:${chrome.card};color:${chrome.text}`;
  if (item.kind !== "link" || !item.url) {
    return `<article style="${cardStyle}">${media}${title}${body}</article>`;
  }
  const href = mergedByUrl.get(item.url) ?? item.url;
  if (item.openIn === "iframe") {
    return `<button type="button" data-frame="${esc(href)}" data-item="${esc(item.id)}" data-title="${esc(item.title)}" style="display:block;width:100%;text-align:left;${cardStyle};cursor:pointer">${media}${title}${body}</button>`;
  }
  const target = item.openIn === "tab" ? ` target="_blank" rel="noopener noreferrer"` : "";
  return `<a href="${esc(href)}" data-item="${esc(item.id)}" data-title="${esc(item.title)}"${target} style="display:block;${cardStyle};text-decoration:none">${media}${title}${body}</a>`;
}

export function visitPage(input: {
  link: PublicLink;
  kind: "bridge" | "bonus";
  destination: string;
  cid: string;
  frames: string[];
  cardUrls: Map<string, string>;
  pixels: PixelInput[];
  theme?: PageTheme | null;
}): string {
  const { link } = input;
  const chrome = pageChrome(input.theme ?? null);
  const pixels = pixelMarkup(input.pixels, input.kind === "bridge" ? input.destination : null);
  if (input.kind === "bridge") {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Continue</title>${pixels}</head><body style="font-family:${STANDALONE_FONT};background:${DEFAULT_PAGE_THEME.background};color:${DEFAULT_PAGE_THEME.text};display:grid;place-items:center;min-height:100vh"><p>Continuing…</p></body></html>`;
  }
  const title = link.row.title || "Offer";
  const intro = link.row.intro ?? "";
  const image =
    link.row.share_image_url || link.items.find((item) => item.imageUrl)?.imageUrl || "";
  const meta = [
    `<title>${esc(title)}</title>`,
    intro ? `<meta name="description" content="${esc(intro)}">` : "",
    `<meta property="og:title" content="${esc(title)}">`,
    intro ? `<meta property="og:description" content="${esc(intro)}">` : "",
    image ? `<meta property="og:image" content="${esc(image)}">` : "",
  ].join("");
  const cards = link.items.map((item) => cardHtml(item, input.cardUrls, chrome)).join("");
  const frames = input.frames
    .map(
      (url, index) =>
        `<iframe src="${esc(url)}" title="Offer" loading="eager" style="position:absolute;inset:0;width:100%;height:100%;border:0;visibility:${index === 0 ? "visible" : "hidden"}"></iframe>`,
    )
    .join("");
  const disclosure = link.row.disclosure
    ? `<footer style="margin-top:1.5rem;color:${chrome.muted};font-size:.85rem">${esc(link.row.disclosure)}</footer>`
    : "";
  const social = socialFromRow(link.row.social_style, link.row.social_links);
  const socials = socialStrip(social.style, social.links);
  const first = input.frames[0] ?? input.destination;
  const continueStyle = input.theme
    ? ` style="display:inline-block;padding:.6rem 1rem;border-radius:.5rem;background:${chrome.button};color:${chrome.buttonText};text-decoration:none"`
    : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${meta}${chrome.fontTag}${pixels}</head><body style="margin:0;font-family:${chrome.bodyFont};font-size:${chrome.bodySize};background:${chrome.background};color:${chrome.text}">
<main style="max-width:960px;margin:0 auto;padding:1.25rem">
<h1 style="font-family:${chrome.headingFont};font-size:${chrome.headingSize};margin:0 0 .5rem">${esc(title)}</h1>
${intro ? `<p style="color:${chrome.intro}">${esc(intro)}</p>` : ""}
<div style="display:flex;flex-direction:column;gap:.75rem;margin:1rem 0">${cards}</div>
${disclosure}
${socials}
<p style="margin:1rem 0"><a id="continue" href="${esc(first)}"${continueStyle}>Continue</a></p>
<div id="frames" style="position:relative;height:70vh;min-height:420px">${frames}</div>
</main>
<script>
(function(){
  var cid = ${js(input.cid)};
  var current = ${js(first)};
  var frames = Array.prototype.slice.call(document.querySelectorAll("#frames iframe"));
  function show(url){
    current = url;
    var cont = document.getElementById("continue");
    if (cont) cont.setAttribute("href", url);
    frames.forEach(function(frame){
      frame.style.visibility = frame.getAttribute("src") === url ? "visible" : "hidden";
    });
  }
  function note(el){
    var item = el.getAttribute("data-item");
    var title = el.getAttribute("data-title") || "";
    if (item) {
      fetch("/api/v1/card-clicks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cid: cid, itemId: item }),
        keepalive: true,
        mode: "same-origin"
      }).catch(function(){});
    }
    if (window.fbq) window.fbq("trackCustom", "BonusClick", { card: title });
    if (window.gtag) window.gtag("event", "bonus_click", { card_title: title });
  }
  document.querySelectorAll("[data-frame]").forEach(function(el){
    el.addEventListener("click", function(){
      show(el.getAttribute("data-frame"));
      note(el);
    });
  });
  document.querySelectorAll("a[data-item]").forEach(function(el){
    el.addEventListener("click", function(){ note(el); });
  });
})();
</script>
</body></html>`;
}

export function bonusFrames(
  destination: string,
  items: LinkItem[],
  merged: (url: string) => string,
): { frames: string[]; cardUrls: Map<string, string> } {
  const cardUrls = new Map<string, string>();
  const iframeSources: string[] = [];
  for (const item of items) {
    if (item.kind !== "link" || !item.url) continue;
    const href = merged(item.url);
    cardUrls.set(item.url, href);
    if (item.openIn === "iframe") iframeSources.push(item.url);
  }
  const frames = frameUrls(
    destination,
    iframeSources.map((url) => cardUrls.get(url) ?? url),
  );
  if (!frames.includes(destination)) frames.unshift(destination);
  return { frames: frames.slice(0, 8), cardUrls };
}
