import { cleanHttpUrl, cleanOptionalHttpUrl } from "@/lib/short-links/rules";
import { STANDALONE_DARK } from "@/lib/theme/standalone-page";

export const SOCIAL_PLATFORMS = [
  ["youtube", "YouTube"],
  ["facebook", "Facebook"],
  ["instagram", "Instagram"],
  ["tiktok", "TikTok"],
  ["snapchat", "Snapchat"],
  ["pinterest", "Pinterest"],
  ["linkedin", "LinkedIn"],
  ["google_business", "Google Business"],
  ["reddit", "Reddit"],
  ["quora", "Quora"],
  ["x", "X"],
  ["threads", "Threads"],
  ["whatsapp", "WhatsApp"],
  ["telegram", "Telegram"],
  ["discord", "Discord"],
  ["twitch", "Twitch"],
  ["website", "Website"],
] as const;

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number][0];
export type SocialStyle = "logos" | "logos_names" | "avatars_names";

export type SocialLink = {
  platform: SocialPlatform;
  url: string;
  name: string | null;
  imageUrl: string | null;
};

const PLATFORM_SET = new Set<string>(SOCIAL_PLATFORMS.map(([id]) => id));

const ICONS: Record<SocialPlatform, string> = {
  youtube:
    '<rect x="3" y="7" width="18" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 10.5v5l4.5-2.5z" fill="currentColor"/>',
  facebook:
    '<path d="M14 8h2V5h-2c-2.2 0-4 1.8-4 4v2H8v3h2v7h3v-7h2.2l.8-3H13V9c0-.6.4-1 1-1z" fill="currentColor"/>',
  instagram:
    '<rect x="4" y="4" width="16" height="16" rx="5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="17.2" cy="6.8" r="1" fill="currentColor"/>',
  tiktok:
    '<path d="M14 5c.6 2.4 2.2 4 4.5 4.4V12c-1.6 0-3-.5-4.2-1.4V16a5 5 0 1 1-5-5c.3 0 .7 0 1 .1V14a2.2 2.2 0 1 0 1.6 2.1V5z" fill="currentColor"/>',
  snapchat:
    '<path d="M12 4.5c2.2 0 3.6 1.6 3.6 3.8 0 1.2.3 2 .8 2.6.4.4 1 .5 1.6.6-.2.8-1.2 1.2-1.6 1.5.5.2 1.4.6 1.6 1.3-1 .4-1.8.2-2.3.6.2.8-.2 1.6-1.2 2-1 .3-1.5-.4-2.5-.4s-1.5.7-2.5.4c-1-.4-1.4-1.2-1.2-2-.5-.4-1.3-.2-2.3-.6.2-.7 1.1-1.1 1.6-1.3-.4-.3-1.4-.7-1.6-1.5.6-.1 1.2-.2 1.6-.6.5-.6.8-1.4.8-2.6C8.4 6.1 9.8 4.5 12 4.5z" fill="currentColor"/>',
  pinterest:
    '<path d="M12 4a8 8 0 0 0-2.9 15.4c-.1-.7-.2-1.7 0-2.4l1.4-5.8s-.3-.7-.3-1.7c0-1.6.9-2.8 2.1-2.8 1 0 1.5.7 1.5 1.6 0 1-.6 2.4-.9 3.7-.3 1.1.5 2 1.6 2 1.9 0 3.2-2.4 3.2-5.3 0-2.2-1.5-3.8-4.2-3.8-3.1 0-5 2.3-5 4.8 0 .9.3 1.8.7 2.3.1.1.1.2.1.3l-.3 1c0 .2-.2.2-.3.1-1.2-.5-1.8-1.9-1.8-3.4C8 7.6 10.2 5 13.4 5c2.8 0 4.6 2 4.6 4.2 0 2.9-1.6 5.3-4 5.3-.8 0-1.5-.4-1.8-1l-.5 1.8c-.2.7-.6 1.4-1 1.9A8 8 0 1 0 12 4z" fill="currentColor"/>',
  linkedin:
    '<path d="M6.5 9.5H9V18H6.5zM7.7 5.2a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM11 9.5h2.4v1.2h.1c.3-.6 1.2-1.3 2.5-1.3 2.6 0 3.1 1.7 3.1 3.9V18H16.6v-4.1c0-1 0-2.2-1.4-2.2s-1.6 1.1-1.6 2.2V18H11z" fill="currentColor"/>',
  google_business: '<path d="M12 3.5 4.5 8v9.5h4.2v-5.2h6.6V17.5h4.2V8z" fill="currentColor"/>',
  reddit:
    '<circle cx="12" cy="13" r="6.5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="9.5" cy="12.5" r="1" fill="currentColor"/><circle cx="14.5" cy="12.5" r="1" fill="currentColor"/><path d="M9.5 15.2c.8.7 1.6 1 2.5 1s1.7-.3 2.5-1" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="17.2" cy="8.2" r="1.5" fill="currentColor"/><path d="M16.2 8.6 14 6.2" stroke="currentColor" stroke-width="1.4"/>',
  quora:
    '<path d="M12 4.5a6.2 6.2 0 0 0-2.2 12.1c.3.1.4.3.3.6l-.5 2.2c1.2-.5 2.2-1.5 2.6-2.6.1-.3.4-.4.7-.3A6.2 6.2 0 0 0 12 4.5z" fill="currentColor"/>',
  x: '<path d="M5 5.5 10.2 12 5.2 18.5h1.8l4-5.2 3.6 5.2H19l-5.5-7.2 4.8-5.8h-1.8l-3.6 4.6-3.2-4.6z" fill="currentColor"/>',
  threads:
    '<path d="M15.5 8.2c-.8-1.6-2.2-2.4-4-2.4-2.6 0-4.5 1.8-4.5 4.6 0 4.2 3.2 6.6 7.2 6.6 2.4 0 4.2-.8 5.3-2.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M9.2 11.2c.4 2.6 2 4.2 4.4 4.2 1.6 0 2.8-.7 3.3-2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  whatsapp:
    '<path d="M12 4.5a7.2 7.2 0 0 0-6.2 10.8L5 19.5l4.3-.8A7.2 7.2 0 1 0 12 4.5z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9.2 9.6c.2 1.6 1.6 3.2 3.2 3.8.4.1.8 0 1.1-.3l.6-.7c.2-.2.4-.2.6-.1l1.4.6c.3.1.4.4.3.7-.3 1.1-1.4 1.8-2.5 1.6-2.4-.4-4.6-2.6-5.2-5-.2-1 .3-2.1 1.3-2.5.2-.1.5 0 .6.2l.6.7c.1.2.1.4 0 .6z" fill="currentColor"/>',
  telegram:
    '<path d="M19.5 6.2 4.8 11.4c-.7.3-.7.8-.1 1l3.6 1.1 1.4 4.3c.2.5.1.7.6.7.3 0 .5-.1.7-.4l2-2 3.8 2.8c.7.4 1.2.2 1.4-.6l2.2-10.4c.2-.9-.3-1.3-.9-.7z" fill="currentColor"/>',
  discord:
    '<path d="M8 7.2 6.6 8.4C5.4 9.8 5 11.6 5.2 14.2l1.6 1.2 1-.8-.4 1.6h8.2l-.4-1.6 1 .8 1.6-1.2c.2-2.6-.2-4.4-1.4-5.8L16 7.2l-1.2.6a8 8 0 0 0-5.6 0z" fill="currentColor"/><circle cx="9.5" cy="12" r="1" fill="#0f1115"/><circle cx="14.5" cy="12" r="1" fill="#0f1115"/>',
  twitch:
    '<path d="M6 4.5h12v8.2l-3.2 3.1H11l-2 2H7.2V15.8H5V6.2z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 8.2v4.2M14 8.2v4.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  website:
    '<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M5 12h14M12 5c2 2 3 4.4 3 7s-1 5-3 7c-2-2-3-4.4-3-7s1-5 3-7z" fill="none" stroke="currentColor" stroke-width="1.5"/>',
};

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function socialPlatformLabel(platform: SocialPlatform): string {
  return SOCIAL_PLATFORMS.find(([id]) => id === platform)?.[1] ?? platform;
}

export function parseSocial(
  body: Record<string, unknown>,
): { ok: true; style: SocialStyle; links: SocialLink[] } | { ok: false; error: string } {
  const styleRaw = body.socialStyle ?? body.social_style;
  let style: SocialStyle = "logos";
  if (typeof styleRaw === "string" && styleRaw.trim()) {
    if (styleRaw !== "logos" && styleRaw !== "logos_names" && styleRaw !== "avatars_names")
      return {
        ok: false,
        error: "Social row is platform logos, logos with names, or account logos with names",
      };
    style = styleRaw;
  }
  const rows = body.socials ?? body.social_links;
  const list = Array.isArray(rows) ? rows : [];
  if (list.length > 24) return { ok: false, error: "A bonus page can list 24 social links" };
  const links: SocialLink[] = [];
  for (const row of list) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const platform = record.platform;
    if (typeof platform !== "string" || !PLATFORM_SET.has(platform))
      return { ok: false, error: "Choose a social platform from the list" };
    const url = cleanHttpUrl(record.url);
    if (!url)
      return {
        ok: false,
        error: "Each social link needs an http:// or https:// address",
      };
    const imageRaw = record.imageUrl ?? record.image_url;
    const imageUrl = cleanOptionalHttpUrl(imageRaw);
    if (typeof imageRaw === "string" && imageRaw.trim() && !imageUrl)
      return {
        ok: false,
        error: "An account logo must be an http:// or https:// image",
      };
    const name = typeof record.name === "string" ? record.name.trim().slice(0, 80) : "";
    links.push({
      platform: platform as SocialPlatform,
      url,
      name: name || null,
      imageUrl,
    });
  }
  return { ok: true, style, links };
}

export function socialFromRow(
  style: string | null | undefined,
  links: unknown,
): { style: SocialStyle; links: SocialLink[] } {
  const parsed = parseSocial({
    socialStyle:
      style === "logos" || style === "logos_names" || style === "avatars_names" ? style : "logos",
    socials: links,
  });
  return parsed.ok ? { style: parsed.style, links: parsed.links } : { style: "logos", links: [] };
}

function icon(platform: SocialPlatform): string {
  return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">${ICONS[platform]}</svg>`;
}

/** Social row for a bonus page. Sits under the page copy and above the offer frame. */
export function socialStrip(style: SocialStyle, links: SocialLink[]): string {
  if (links.length === 0) return "";
  const showName = style !== "logos";
  const chips = links
    .map((link) => {
      const label = link.name || socialPlatformLabel(link.platform);
      const mark =
        style === "avatars_names" && link.imageUrl
          ? `<img src="${esc(link.imageUrl)}" alt="" width="32" height="32" style="width:2rem;height:2rem;border-radius:999px;object-fit:cover;display:block">`
          : `<span style="width:2rem;height:2rem;border-radius:999px;display:grid;place-items:center;background:${STANDALONE_DARK.surfaceRaised};color:${STANDALONE_DARK.text}">${icon(link.platform)}</span>`;
      const name = showName ? `<span style="font-size:.9rem">${esc(label)}</span>` : "";
      return `<a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}" style="display:inline-flex;align-items:center;gap:.45rem;color:inherit;text-decoration:none">${mark}${name}</a>`;
    })
    .join("");
  return `<nav aria-label="Social" style="display:flex;flex-wrap:wrap;gap:.85rem 1rem;align-items:center;margin:1rem 0">${chips}</nav>`;
}
