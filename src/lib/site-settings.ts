/**
 * The site's own branding and links, which its admins (ADMIN_EMAILS) change on
 * /settings. Stored as one JSON row (`site_settings`, id 1); anything left
 * empty there falls back to the defaults below, which are this repository's.
 *
 * Pure: shared by the server (lib/site-settings.server.ts) and the pages.
 */

import { SITE_DOMAIN } from "@/site.config";

export const DEFAULT_SITE_NAME = "f(Redirect)";
export const DEFAULT_ACCENT = "#7dd3fc";

/** Links the app and home page recommend. The defaults are affiliate links. */
export type SiteLinks = {
  /** Signing up for HighLevel. */
  highlevel: string;
  /** Joining HighLevel's affiliate program. */
  highlevelAffiliate: string;
  /** Signing up for beehiiv. */
  beehiiv: string;
  /** Joining SparkLoop. */
  sparkloop: string;
  /** Where to buy a domain. */
  domainShop: string;
  /** The offer the home page shows inside its example frame. */
  exampleOffer: string;
};

export const DEFAULT_LINKS: SiteLinks = {
  highlevel: "https://www.gohighlevel.com/?fp_ref=actioneditor",
  highlevelAffiliate: "https://affiliate.gohighlevel.com?sref=35riiqc",
  beehiiv: "https://www.beehiiv.com?via=dd172d",
  sparkloop: "https://dash.sparkloop.app/signup?aff=287a53f7",
  domainShop:
    "https://namecheap.pxf.io/c/3933295/386170/5618?u=https%3A%2F%2Fwww.namecheap.com%2Fdomains%2Fregistration%2Fresults.aspx",
  exampleOffer: "https://www.actioneditor.com/",
};

export const LINK_LABELS: Record<keyof SiteLinks, string> = {
  highlevel: "HighLevel sign-up",
  highlevelAffiliate: "HighLevel affiliate program",
  beehiiv: "beehiiv sign-up",
  sparkloop: "SparkLoop sign-up",
  domainShop: "Buy a domain",
  exampleOffer: "Home page example offer",
};

/** What is stored. Every field is optional: empty means the default. */
export type StoredSiteSettings = {
  siteName?: string;
  logoUrl?: string;
  accentColor?: string;
  supportEmail?: string;
  operatorName?: string;
  links?: Partial<SiteLinks>;
  /** Markdown. Empty means the built-in policy. */
  privacy?: string;
  terms?: string;
};

/** What pages read: defaults filled in. */
export type SiteBrand = {
  siteName: string;
  /** True while the name is the default and no logo is set: pages draw the f(Redirect) wordmark. */
  defaultMark: boolean;
  logoUrl: string | null;
  accentColor: string;
  supportEmail: string | null;
  /** Who runs the site, for the legal pages ("we"). */
  operatorName: string;
  domain: string;
  links: SiteLinks;
};

export const LIMITS = {
  siteName: 60,
  operatorName: 120,
  supportEmail: 200,
  url: 2000,
  /** A data: URL from an uploaded logo. */
  logoDataUrl: 300_000,
  legal: 60_000,
};

const HEX = /^#[0-9a-f]{6}$/i;
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const LOGO_DATA = /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

function text(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > max) throw new Error(`Too long (at most ${max} characters)`);
  return trimmed;
}

/** An https (or http) address, or undefined when empty. Throws on anything else. */
export function cleanUrl(value: unknown, field: string): string | undefined {
  const raw = text(value, LIMITS.url);
  if (!raw) return undefined;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${field}: enter a full address starting with https://`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new Error(`${field}: enter a full address starting with https://`);
  return url.toString();
}

/**
 * Pure: checks what the settings form sent and keeps only known fields.
 * Throws an Error whose message can be shown to the admin.
 */
export function validateSiteSettings(input: unknown): StoredSiteSettings {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out: StoredSiteSettings = {};

  const siteName = text(raw.siteName, LIMITS.siteName);
  if (siteName) out.siteName = siteName;

  const operatorName = text(raw.operatorName, LIMITS.operatorName);
  if (operatorName) out.operatorName = operatorName;

  const supportEmail = text(raw.supportEmail, LIMITS.supportEmail);
  if (supportEmail) {
    if (!EMAIL.test(supportEmail)) throw new Error("Support email: enter an email address");
    out.supportEmail = supportEmail;
  }

  const accent = text(raw.accentColor, 7);
  if (accent) {
    if (!HEX.test(accent)) throw new Error("Accent color: use a hex color such as #7dd3fc");
    out.accentColor = accent.toLowerCase();
  }

  if (typeof raw.logoUrl === "string" && raw.logoUrl.trim().startsWith("data:")) {
    const data = raw.logoUrl.trim();
    if (data.length > LIMITS.logoDataUrl)
      throw new Error("Logo: the image is too large (keep it under about 200 KB)");
    if (!LOGO_DATA.test(data)) throw new Error("Logo: use a PNG, JPEG, WebP, GIF or SVG image");
    out.logoUrl = data;
  } else {
    const logo = cleanUrl(raw.logoUrl, "Logo");
    if (logo) out.logoUrl = logo;
  }

  const links = (raw.links && typeof raw.links === "object" ? raw.links : {}) as Record<
    string,
    unknown
  >;
  const cleanLinks: Partial<SiteLinks> = {};
  for (const key of Object.keys(DEFAULT_LINKS) as (keyof SiteLinks)[]) {
    const url = cleanUrl(links[key], LINK_LABELS[key]);
    if (url) cleanLinks[key] = url;
  }
  if (Object.keys(cleanLinks).length) out.links = cleanLinks;

  const privacy = text(raw.privacy, LIMITS.legal);
  if (privacy) out.privacy = privacy;
  const terms = text(raw.terms, LIMITS.legal);
  if (terms) out.terms = terms;

  return out;
}

/** Pure: the stored settings with the defaults filled in. */
export function siteBrand(stored: StoredSiteSettings): SiteBrand {
  const siteName = stored.siteName || DEFAULT_SITE_NAME;
  const logoUrl = stored.logoUrl || null;
  return {
    siteName,
    defaultMark: siteName === DEFAULT_SITE_NAME && !logoUrl,
    logoUrl,
    accentColor: stored.accentColor || DEFAULT_ACCENT,
    supportEmail: stored.supportEmail || null,
    operatorName: stored.operatorName || `the operator of ${SITE_DOMAIN}`,
    domain: SITE_DOMAIN,
    links: { ...DEFAULT_LINKS, ...(stored.links ?? {}) },
  };
}

/** Pure: replaces the default brand name in a message with the site's. */
export function rebrandText(value: string, siteName: string): string {
  if (siteName === DEFAULT_SITE_NAME) return value;
  return value.replaceAll(DEFAULT_SITE_NAME, siteName).replaceAll("fRedirect", siteName);
}

/** Pure: the same, through a whole messages tree. */
export function rebrandMessages<T>(messages: T, siteName: string): T {
  if (siteName === DEFAULT_SITE_NAME) return messages;
  const walk = (value: unknown): unknown => {
    if (typeof value === "string") return rebrandText(value, siteName);
    if (value && typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value)) out[k] = walk(v);
      return out;
    }
    return value;
  };
  return walk(messages) as T;
}
