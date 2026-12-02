import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assertOptInTarget, beehiivSubscribersForLink } from "@/lib/short-links/audience";
import {
  domainAccessMap,
  domainManageable,
  domainRole,
  linkSharedWith,
} from "@/lib/short-links/domain-access";
import type { ExpireUnit } from "@/lib/short-links/expiry";
import { type OptInConfig, optInFromRow, parseOptIn } from "@/lib/short-links/opt-in";
import { type PageTheme, pageThemeFromRow, parsePageTheme } from "@/lib/short-links/page-theme";
import { hashLinkPassword } from "@/lib/short-links/password";
import { qrImageUrl, qrTarget } from "@/lib/short-links/qr";
import {
  cleanHostname,
  cleanHttpUrl,
  cleanOptionalHttpUrl,
  cleanPixel,
  cleanSlug,
  type DeviceClass,
  type DeviceRule,
  destinationHost,
  isBlockedHost,
  isUnsafeFetchHost,
  type LinkMode,
  type OpenIn,
  type PixelInput,
  type PixelProvider,
} from "@/lib/short-links/rules";
import {
  parseSocial,
  type SocialLink,
  type SocialStyle,
  socialFromRow,
} from "@/lib/short-links/social";
import {
  fieldsFromRows,
  parseWebhookFields,
  visitUnitOk,
  type WebhookFields,
  type WebhookRow,
  webhookRows,
} from "@/lib/short-links/webhooks";
import { getServiceSupabase } from "@/lib/supabase/service";

import { FREDIRECT_POSTBACK_ORIGIN as POSTBACK_ORIGIN } from "@/lib/sites/fredirect-host";
const CREATE_LIMIT = 30;

export type LinkItem = {
  id: string;
  kind: "text" | "link";
  title: string;
  body: string | null;
  url: string | null;
  imageUrl: string | null;
  videoUrl: string | null;
  openIn: OpenIn | null;
};

export type ShortLinkView = {
  id: string;
  domainId: string;
  hostname: string;
  groupKey: string;
  slug: string;
  publicUrl: string;
  destinationUrl: string;
  mode: LinkMode;
  title: string | null;
  intro: string | null;
  disclosure: string | null;
  shareImageUrl: string | null;
  affiliateLinkId: string | null;
  enabled: boolean;
  expiresAt: string | null;
  expiredDestinationUrl: string | null;
  visitTtl: { amount: number; unit: ExpireUnit } | null;
  passwordSet: boolean;
  optIn: OptInConfig;
  postbackUrl: string;
  webhooks: WebhookFields;
  devices: DeviceRule[];
  items: LinkItem[];
  pixels: PixelInput[];
  socialStyle: SocialStyle;
  socials: SocialLink[];
  pageTheme: PageTheme | null;
  qrTarget: string;
  qrImageUrl: string;
  canShare: boolean;
};

type LinkRow = {
  id: string;
  domain_id: string;
  group_key: string;
  slug: string;
  destination_url: string;
  mode: LinkMode;
  title: string | null;
  intro: string | null;
  disclosure: string | null;
  share_image_url: string | null;
  affiliate_link_id: string | null;
  enabled: boolean;
  expires_at: string | null;
  expired_destination_url: string | null;
  visit_ttl_amount: number | null;
  visit_ttl_unit: ExpireUnit | null;
  password_hash: string | null;
  opt_in_mode: string | null;
  opt_in_provider: string | null;
  opt_in_target_id: string | null;
  opt_in_fields: string[] | null;
  opt_in_embed_url: string | null;
  opt_in_sparkloop_script: string | null;
  opt_in_sparkloop_id: string | null;
  opt_in_sparkloop_url: string | null;
  social_style: string | null;
  social_links: unknown;
  page_theme: unknown;
  postback_token: string;
  owner_user_id: string;
};

export type WriteInput = {
  domainId: string;
  slug: string;
  destinationUrl: string;
  mode: LinkMode;
  title: string | null;
  intro: string | null;
  disclosure: string | null;
  shareImageUrl: string | null;
  affiliateLinkId: string | null;
  enabled: boolean;
  expiresAt: string | null;
  expiredDestinationUrl: string | null;
  visitTtl: { amount: number; unit: ExpireUnit } | null;
  webhooks: WebhookFields;
  password: string | null | undefined;
  optIn: OptInConfig;
  devices: DeviceRule[];
  items: Array<Omit<LinkItem, "id"> & { id?: string | null }>;
  pixels: PixelInput[];
  socialStyle: SocialStyle;
  socials: SocialLink[];
  /** Undefined leaves the saved look alone. Null clears it. */
  pageTheme: PageTheme | null | undefined;
};

function textOrNull(raw: unknown, max: number): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (!text) return null;
  return text.slice(0, max);
}

export function parseWriteBody(
  body: Record<string, unknown>,
):
  | { ok: true; value: Omit<WriteInput, "domainId"> & { domainId?: string } }
  | { ok: false; error: string } {
  const slug = cleanSlug(body.slug);
  if (slug === null)
    return {
      ok: false,
      error: "Short code must be 2–40 letters, numbers, or hyphens",
    };
  const destinationUrl = cleanHttpUrl(body.destinationUrl ?? body.destination_url);
  if (!destinationUrl)
    return {
      ok: false,
      error: "Destination must start with http:// or https://",
    };
  const mode: LinkMode = body.mode === "bonus" ? "bonus" : "redirect";
  const shareImageUrl = cleanOptionalHttpUrl(body.shareImageUrl ?? body.share_image_url);
  if ((body.shareImageUrl || body.share_image_url) && !shareImageUrl) {
    return {
      ok: false,
      error: "Share image must be an http:// or https:// URL",
    };
  }
  const expiresRaw = body.expiresAt ?? body.expires_at;
  let expiresAt: string | null = null;
  if (typeof expiresRaw === "string" && expiresRaw.trim()) {
    const at = Date.parse(expiresRaw);
    if (!Number.isFinite(at)) return { ok: false, error: "Expiration is not a valid date" };
    expiresAt = new Date(at).toISOString();
  }
  let visitTtl: { amount: number; unit: ExpireUnit } | null = null;
  const ttlRaw = body.visitTtl ?? body.visit_ttl;
  if (ttlRaw && typeof ttlRaw === "object") {
    const record = ttlRaw as Record<string, unknown>;
    const amount = Number(record.amount);
    if (!Number.isInteger(amount) || amount < 1 || amount > 999 || !visitUnitOk(record.unit))
      return {
        ok: false,
        error: "Visitor expiry must be 1–999 hours, days, weeks, or months",
      };
    visitTtl = { amount, unit: record.unit };
  }
  if (visitTtl && expiresAt)
    return {
      ok: false,
      error: "Use either a visitor duration or a fixed expiry date",
    };
  if (visitTtl) expiresAt = null;
  const hooks = parseWebhookFields(body.webhooks);
  if (!hooks.ok) return hooks;
  const expiredRaw = body.expiredDestinationUrl ?? body.expired_destination_url;
  let expiredDestinationUrl: string | null = null;
  if (typeof expiredRaw === "string" && expiredRaw.trim()) {
    expiredDestinationUrl = cleanHttpUrl(expiredRaw);
    if (!expiredDestinationUrl)
      return {
        ok: false,
        error: "The address after expiry must start with http:// or https://",
      };
  }
  let password: string | null | undefined;
  if (body.password === undefined) password = undefined;
  else if (body.password === null || body.password === "") password = null;
  else if (
    typeof body.password === "string" &&
    body.password.length >= 4 &&
    body.password.length <= 80
  )
    password = body.password;
  else
    return {
      ok: false,
      error: "Password must be 4–80 characters, or empty to remove it",
    };

  const devices: DeviceRule[] = [];
  const deviceRows = Array.isArray(body.devices) ? body.devices : [];
  for (const row of deviceRows) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const device = record.device;
    if (device !== "mobile" && device !== "tablet" && device !== "desktop" && device !== "agent")
      continue;
    const url = cleanHttpUrl(record.destinationUrl ?? record.destination_url);
    if (!url)
      return {
        ok: false,
        error: `The ${device} destination must be an http:// or https:// URL`,
      };
    let deviceExpires: string | null = null;
    const rawEnd = record.expiresAt ?? record.expires_at;
    if (typeof rawEnd === "string" && rawEnd.trim()) {
      const at = Date.parse(rawEnd);
      if (!Number.isFinite(at))
        return { ok: false, error: `${device} expiration is not a valid date` };
      deviceExpires = new Date(at).toISOString();
    }
    let visitExpires: string | null = null;
    const rawVisit = record.visitExpiresAt ?? record.visit_expires_at;
    if (typeof rawVisit === "string" && rawVisit.trim()) {
      const at = Date.parse(rawVisit);
      if (!Number.isFinite(at))
        return {
          ok: false,
          error: `${device} expiration is not a valid date`,
        };
      visitExpires = new Date(at).toISOString();
    }
    let deviceVisitTtl: { amount: number; unit: ExpireUnit } | null = null;
    const deviceTtlRaw = record.visitTtl ?? record.visit_ttl;
    if (deviceTtlRaw && typeof deviceTtlRaw === "object") {
      const ttl = deviceTtlRaw as Record<string, unknown>;
      const amount = Number(ttl.amount);
      if (!Number.isInteger(amount) || amount < 1 || amount > 999 || !visitUnitOk(ttl.unit))
        return {
          ok: false,
          error: `${device} visitor expiry must be 1–999 hours, days, weeks, or months`,
        };
      deviceVisitTtl = { amount, unit: ttl.unit };
    }
    if (deviceVisitTtl && deviceExpires)
      return {
        ok: false,
        error: `Use either a date or a visitor duration for ${device}`,
      };
    if (devices.some((d) => d.device === device)) continue;
    devices.push({
      device,
      destinationUrl: url,
      expiresAt: deviceExpires,
      visitExpiresAt: visitExpires,
      visitTtl: deviceVisitTtl,
    });
  }

  const items: WriteInput["items"] = [];
  const itemRows = Array.isArray(body.items) ? body.items : [];
  for (const row of itemRows) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const kind = record.kind === "link" ? "link" : "text";
    const title = textOrNull(record.title, 120) ?? "";
    const bodyText = textOrNull(record.body, 500);
    const imageUrl = cleanOptionalHttpUrl(record.imageUrl ?? record.image_url);
    const videoUrl = cleanOptionalHttpUrl(record.videoUrl ?? record.video_url);
    if (
      (record.imageUrl || record.image_url) &&
      typeof (record.imageUrl ?? record.image_url) === "string" &&
      String(record.imageUrl ?? record.image_url).trim() &&
      !imageUrl
    ) {
      return {
        ok: false,
        error: "A card photo must be an http:// or https:// URL",
      };
    }
    if (
      (record.videoUrl || record.video_url) &&
      typeof (record.videoUrl ?? record.video_url) === "string" &&
      String(record.videoUrl ?? record.video_url).trim() &&
      !videoUrl
    ) {
      return {
        ok: false,
        error: "A card video must be an http:// or https:// URL",
      };
    }
    let url: string | null = null;
    let openIn: OpenIn | null = null;
    if (kind === "link") {
      url = cleanHttpUrl(record.url);
      if (!url)
        return {
          ok: false,
          error: "Each link card needs an http:// or https:// URL",
        };
      const openRaw = record.openIn ?? record.open_in;
      openIn = openRaw === "page" || openRaw === "tab" || openRaw === "iframe" ? openRaw : "iframe";
    }
    const id =
      typeof record.id === "string" && /^[0-9a-f-]{36}$/i.test(record.id) ? record.id : null;
    items.push({
      id,
      kind,
      title,
      body: bodyText,
      url,
      imageUrl,
      videoUrl,
      openIn,
    });
  }

  const pixels: PixelInput[] = [];
  const pixelRows = Array.isArray(body.pixels) ? body.pixels : [];
  for (const row of pixelRows) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const idRaw = record.pixelId ?? record.pixel_id;
    if (typeof idRaw === "string" && !idRaw.trim()) continue;
    const pixel = cleanPixel(record.provider, idRaw, record.label);
    if (!pixel) return { ok: false, error: "A pixel id does not match that network" };
    pixels.push(pixel);
  }

  const optIn = parseOptIn(body.optIn ?? body.opt_in);
  if (!optIn.ok) return optIn;
  const themeRaw =
    "pageTheme" in body ? body.pageTheme : "page_theme" in body ? body.page_theme : undefined;
  const pageTheme = themeRaw === undefined ? undefined : parsePageTheme(themeRaw);
  if (pageTheme && !pageTheme.ok) return pageTheme;
  const social = parseSocial(body);
  if (!social.ok) return social;
  const domainId = typeof body.domainId === "string" ? body.domainId : undefined;
  const affiliate = body.affiliateLinkId ?? body.affiliate_link_id;
  return {
    ok: true,
    value: {
      domainId,
      slug,
      destinationUrl,
      mode,
      title: textOrNull(body.title, 120),
      intro: textOrNull(body.intro, 2000),
      disclosure: textOrNull(body.disclosure, 2000),
      shareImageUrl,
      affiliateLinkId: typeof affiliate === "string" && affiliate ? affiliate : null,
      enabled: body.enabled !== false,
      expiresAt,
      expiredDestinationUrl,
      visitTtl,
      webhooks: hooks.fields,
      password,
      optIn: optIn.value,
      devices,
      items,
      pixels,
      socialStyle: social.style,
      socials: social.links,
      pageTheme: pageTheme ? pageTheme.value : undefined,
    },
  };
}

let blockedCache: { keys: string[]; exp: number } | null = null;

export async function blockedHostnames(supabase: SupabaseClient): Promise<string[]> {
  if (blockedCache && blockedCache.exp > Date.now()) return blockedCache.keys;
  const { data } = await supabase.from("blocked_destinations").select("hostname");
  const keys = (data ?? []).map((row) => String((row as { hostname: string }).hostname));
  blockedCache = { keys, exp: Date.now() + 30_000 };
  return keys;
}

export async function assertDestinationAllowed(
  supabase: SupabaseClient,
  url: string,
): Promise<string | null> {
  const host = destinationHost(url);
  if (!host) return "Destination must be an http:// or https:// URL";
  if (isUnsafeFetchHost(host)) return "That destination is not allowed";
  const blocked = await blockedHostnames(supabase);
  if (isBlockedHost(host, blocked)) return "That destination is not allowed";
  const { data } = await supabase
    .from("link_domains")
    .select("hostname")
    .eq("hostname", host.toLowerCase())
    .maybeSingle();
  if (data) return "A short link cannot send people to another short-link host";
  return null;
}

/** Pending domains can hold links before DNS is checked. Failed ones cannot. */
export function domainCanHostLinks(status: string): boolean {
  return status === "active" || status === "pending";
}

async function customDomain(supabase: SupabaseClient, domainId: string): Promise<boolean> {
  const { data } = await supabase
    .from("link_domains")
    .select("kind")
    .eq("id", domainId)
    .maybeSingle();
  return data?.kind === "custom";
}

async function hostnameFor(
  supabase: SupabaseClient,
  domainId: string,
): Promise<{ hostname: string; groupKey: string } | null> {
  const { data } = await supabase
    .from("link_domains")
    .select("hostname, group_key, status")
    .eq("id", domainId)
    .maybeSingle();
  if (!data || !domainCanHostLinks(String(data.status))) return null;
  return { hostname: String(data.hostname), groupKey: String(data.group_key) };
}

export async function linkTraffic(
  supabase: SupabaseClient,
  linkIds: string[],
): Promise<Record<string, { clicks: number; conversions: number; amount: number }>> {
  const out: Record<string, { clicks: number; conversions: number; amount: number }> = {};
  for (const id of linkIds) out[id] = { clicks: 0, conversions: 0, amount: 0 };
  if (linkIds.length === 0) return out;
  await Promise.all(
    linkIds.map(async (id) => {
      const [clicks, conversions] = await Promise.all([
        supabase
          .from("short_link_clicks")
          .select("id", { count: "exact", head: true })
          .eq("short_link_id", id),
        supabase.from("short_link_conversions").select("amount").eq("short_link_id", id),
      ]);
      let amount = 0;
      for (const row of conversions.data ?? []) {
        const value = Number((row as { amount: number | null }).amount);
        if (Number.isFinite(value)) amount += value;
      }
      out[id] = {
        clicks: clicks.count ?? 0,
        conversions: (conversions.data ?? []).length,
        amount,
      };
    }),
  );
  return out;
}

function viewFrom(
  row: LinkRow,
  hostname: string,
  devices: DeviceRule[],
  items: LinkItem[],
  pixels: PixelInput[],
  webhooks: WebhookFields,
): ShortLinkView {
  const publicUrl = row.slug ? `https://${hostname}/${row.slug}` : `https://${hostname}`;
  const social = socialFromRow(row.social_style, row.social_links);
  return {
    id: row.id,
    domainId: row.domain_id,
    hostname,
    groupKey: row.group_key,
    slug: row.slug,
    publicUrl,
    destinationUrl: row.destination_url,
    mode: row.mode,
    title: row.title,
    intro: row.intro,
    disclosure: row.disclosure,
    shareImageUrl: row.share_image_url,
    affiliateLinkId: row.affiliate_link_id,
    enabled: row.enabled,
    expiresAt: row.expires_at,
    expiredDestinationUrl: row.expired_destination_url,
    visitTtl:
      row.visit_ttl_amount && row.visit_ttl_unit
        ? { amount: row.visit_ttl_amount, unit: row.visit_ttl_unit }
        : null,
    passwordSet: Boolean(row.password_hash),
    optIn: optInFromRow(row),
    postbackUrl: `${POSTBACK_ORIGIN}/api/v1/postbacks/${row.postback_token}`,
    webhooks,
    devices,
    items,
    pixels,
    socialStyle: social.style,
    socials: social.links,
    pageTheme: pageThemeFromRow(row.page_theme),
    qrTarget: qrTarget(publicUrl),
    qrImageUrl: qrImageUrl(row.id),
    canShare: false,
  };
}

async function children(supabase: SupabaseClient, ids: string[]) {
  const empty = {
    devices: new Map<string, DeviceRule[]>(),
    items: new Map<string, LinkItem[]>(),
    pixels: new Map<string, PixelInput[]>(),
    webhooks: new Map<string, WebhookFields>(),
  };
  if (ids.length === 0) return empty;
  const [deviceRes, itemRes, pixelRes, hookRes] = await Promise.all([
    supabase
      .from("short_link_devices")
      .select(
        "short_link_id, device, destination_url, expires_at, visit_expires_at, visit_ttl_amount, visit_ttl_unit",
      )
      .in("short_link_id", ids),
    supabase
      .from("short_link_items")
      .select("id, short_link_id, kind, title, body, url, image_url, video_url, open_in, position")
      .in("short_link_id", ids)
      .order("position"),
    supabase
      .from("short_link_pixels")
      .select("short_link_id, provider, pixel_id, label")
      .in("short_link_id", ids),
    supabase
      .from("short_link_webhooks")
      .select("short_link_id, event, device, url")
      .in("short_link_id", ids),
  ]);
  for (const row of deviceRes.data ?? []) {
    const id = String((row as { short_link_id: string }).short_link_id);
    const list = empty.devices.get(id) ?? [];
    list.push({
      device: (row as { device: DeviceClass }).device,
      destinationUrl: String((row as { destination_url: string }).destination_url),
      expiresAt: (row as { expires_at: string | null }).expires_at ?? null,
      visitExpiresAt: (row as { visit_expires_at?: string | null }).visit_expires_at ?? null,
      visitTtl:
        (row as { visit_ttl_amount?: number | null }).visit_ttl_amount &&
        (row as { visit_ttl_unit?: ExpireUnit | null }).visit_ttl_unit
          ? {
              amount: (row as { visit_ttl_amount: number }).visit_ttl_amount,
              unit: (row as { visit_ttl_unit: ExpireUnit }).visit_ttl_unit,
            }
          : null,
    });
    empty.devices.set(id, list);
  }
  for (const row of itemRes.data ?? []) {
    const id = String((row as { short_link_id: string }).short_link_id);
    const list = empty.items.get(id) ?? [];
    const kind = (row as { kind: "text" | "link" }).kind;
    list.push({
      id: String((row as { id: string }).id),
      kind,
      title: String((row as { title: string }).title ?? ""),
      body: (row as { body: string | null }).body ?? null,
      url: (row as { url: string | null }).url ?? null,
      imageUrl: (row as { image_url: string | null }).image_url ?? null,
      videoUrl: (row as { video_url: string | null }).video_url ?? null,
      openIn: kind === "link" ? ((row as { open_in: OpenIn | null }).open_in ?? "iframe") : null,
    });
    empty.items.set(id, list);
  }
  for (const row of pixelRes.data ?? []) {
    const id = String((row as { short_link_id: string }).short_link_id);
    const list = empty.pixels.get(id) ?? [];
    list.push({
      provider: (row as { provider: PixelProvider }).provider,
      pixelId: String((row as { pixel_id: string }).pixel_id),
      label: (row as { label: string | null }).label ?? null,
    });
    empty.pixels.set(id, list);
  }
  const grouped = new Map<string, WebhookRow[]>();
  for (const row of hookRes.data ?? []) {
    const id = String((row as { short_link_id: string }).short_link_id);
    const list = grouped.get(id) ?? [];
    const device = (row as { device: DeviceClass | null }).device;
    list.push({
      event: (row as { event: "click" | "conversion" | "subscription" }).event,
      device,
      url: String((row as { url: string }).url),
    });
    grouped.set(id, list);
  }
  for (const [id, rows] of grouped) empty.webhooks.set(id, fieldsFromRows(rows));
  return empty;
}

async function hostMap(supabase: SupabaseClient, domainIds: string[]) {
  const map = new Map<string, string>();
  if (domainIds.length === 0) return map;
  const { data } = await supabase.from("link_domains").select("id, hostname").in("id", domainIds);
  for (const row of data ?? [])
    map.set(String((row as { id: string }).id), String((row as { hostname: string }).hostname));
  return map;
}

/**
 * The links one person may see: the ones they own, the links on a domain
 * someone shared with them to edit or manage, and links shared with them
 * directly. Nothing else: there is no workspace listing (experience ids are
 * gone, and the one install held everyone's links).
 */
export async function listLinks(
  supabase: SupabaseClient,
  filter: { ownerUserId: string },
): Promise<ShortLinkView[]> {
  const ownerUserId = filter.ownerUserId;
  if (!ownerUserId) return [];
  const chunks: LinkRow[] = [];
  const { data: ownedRows } = await supabase
    .from("short_links")
    .select("*")
    .order("created_at", { ascending: false })
    .eq("owner_user_id", ownerUserId);
  chunks.push(...((ownedRows ?? []) as LinkRow[]));
  const access = await domainAccessMap(supabase, ownerUserId);
  const { data: ownedDomainRows } = await supabase
    .from("link_domains")
    .select("id")
    .eq("owner_user_id", ownerUserId);
  const ownedDomainIds = new Set((ownedDomainRows ?? []).map((row) => String(row.id)));
  // Domains this person owns or that are shared with them bring every link
  // on them, including links collaborators made. Duplicates of the owned
  // pull above are removed by id below.
  const sharedIds = [...access.entries()]
    .filter(([, role]) => role === "editor" || role === "manager")
    .map(([id]) => id);
  if (sharedIds.length > 0) {
    const { data } = await supabase.from("short_links").select("*").in("domain_id", sharedIds);
    chunks.push(...((data ?? []) as LinkRow[]));
  }
  const { data: directShares } = await supabase
    .from("short_link_shares")
    .select("short_link_id")
    .eq("user_id", ownerUserId);
  const already = new Set(chunks.map((row) => row.id));
  const extraIds = (directShares ?? [])
    .map((row) => String(row.short_link_id))
    .filter((id) => !already.has(id));
  if (extraIds.length > 0) {
    const { data } = await supabase.from("short_links").select("*").in("id", extraIds);
    chunks.push(...((data ?? []) as LinkRow[]));
  }
  const seen = new Set<string>();
  const rows = chunks.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
  const ids = rows.map((row) => row.id);
  const shareableDomains = ownedDomainIds;
  const [kids, hosts] = await Promise.all([
    children(supabase, ids),
    hostMap(
      supabase,
      rows.map((row) => row.domain_id),
    ),
  ]);
  return rows.map((row) => ({
    ...viewFrom(
      row,
      hosts.get(row.domain_id) ?? "",
      kids.devices.get(row.id) ?? [],
      kids.items.get(row.id) ?? [],
      kids.pixels.get(row.id) ?? [],
      kids.webhooks.get(row.id) ?? fieldsFromRows([]),
    ),
    canShare: row.owner_user_id === ownerUserId || shareableDomains.has(row.domain_id),
  }));
}

export async function loadOwnedLink(supabase: SupabaseClient, id: string, ownerUserId: string) {
  const { data } = await supabase.from("short_links").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  const row = data as LinkRow;
  const { data: domain } = await supabase
    .from("link_domains")
    .select("kind, owner_user_id")
    .eq("id", row.domain_id)
    .maybeSingle();
  if (domain?.kind === "platform") {
    if (row.owner_user_id !== ownerUserId && !(await linkSharedWith(supabase, ownerUserId, row.id)))
      return null;
  } else if (
    !(await domainManageable(supabase, ownerUserId, row.domain_id)) &&
    !(await linkSharedWith(supabase, ownerUserId, row.id))
  ) {
    return null;
  }
  const [kids, hosts] = await Promise.all([
    children(supabase, [row.id]),
    hostMap(supabase, [row.domain_id]),
  ]);
  const view = viewFrom(
    row,
    hosts.get(row.domain_id) ?? "",
    kids.devices.get(row.id) ?? [],
    kids.items.get(row.id) ?? [],
    kids.pixels.get(row.id) ?? [],
    kids.webhooks.get(row.id) ?? fieldsFromRows([]),
  );
  view.canShare = row.owner_user_id === ownerUserId || domain?.owner_user_id === ownerUserId;
  return { row, view };
}

async function replaceChildren(supabase: SupabaseClient, linkId: string, input: WriteInput) {
  await supabase.from("short_link_devices").delete().eq("short_link_id", linkId);
  if (input.devices.length > 0) {
    await supabase.from("short_link_devices").insert(
      input.devices.map((device) => ({
        short_link_id: linkId,
        device: device.device,
        destination_url: device.destinationUrl,
        expires_at: device.expiresAt,
        visit_expires_at: device.visitExpiresAt ?? null,
        visit_ttl_amount: device.visitTtl?.amount ?? null,
        visit_ttl_unit: device.visitTtl?.unit ?? null,
      })),
    );
  }
  await supabase.from("short_link_pixels").delete().eq("short_link_id", linkId);
  if (input.pixels.length > 0) {
    await supabase.from("short_link_pixels").insert(
      input.pixels.map((pixel) => ({
        short_link_id: linkId,
        provider: pixel.provider,
        pixel_id: pixel.pixelId,
        label: pixel.label,
      })),
    );
  }
  const { data: existing } = await supabase
    .from("short_link_items")
    .select("id")
    .eq("short_link_id", linkId);
  const existingIds = new Set((existing ?? []).map((row) => String((row as { id: string }).id)));
  const keep = new Set(
    input.items.map((item) => item.id).filter((id): id is string => Boolean(id)),
  );
  const remove = [...existingIds].filter((id) => !keep.has(id));
  const updated = new Set<string>();
  if (remove.length > 0) await supabase.from("short_link_items").delete().in("id", remove);
  for (let i = 0; i < input.items.length; i++) {
    const item = input.items[i];
    const payload = {
      position: i,
      kind: item.kind,
      title: item.title,
      body: item.body,
      url: item.url,
      image_url: item.imageUrl,
      video_url: item.videoUrl,
      open_in: item.openIn,
    };
    // Only ids that already belong to this link are updated; anything else
    // (an id copied from another link, or a repeat) is inserted as new.
    if (item.id && existingIds.has(item.id) && !updated.has(item.id)) {
      updated.add(item.id);
      await supabase
        .from("short_link_items")
        .update(payload)
        .eq("id", item.id)
        .eq("short_link_id", linkId);
    } else {
      await supabase.from("short_link_items").insert({ ...payload, short_link_id: linkId });
    }
  }
  await supabase.from("short_link_webhooks").delete().eq("short_link_id", linkId);
  const hooks = webhookRows(input.webhooks);
  if (hooks.length > 0) {
    await supabase.from("short_link_webhooks").insert(
      hooks.map((hook) => ({
        short_link_id: linkId,
        event: hook.event,
        device: hook.device,
        url: hook.url,
      })),
    );
  }
}

/**
 * A link may carry an affiliate program its editor owns, or the one it already
 * carries (a collaborator saving someone's link keeps the owner's program).
 * Programs were once open to anyone on the same experience, which with one
 * install meant anyone's.
 */
async function affiliateOwned(
  supabase: SupabaseClient,
  ownerUserId: string,
  affiliateLinkId: string | null,
  alreadyOnLink: string | null = null,
) {
  if (!affiliateLinkId) return true;
  if (alreadyOnLink && affiliateLinkId === alreadyOnLink) return true;
  const { data } = await supabase
    .from("affiliate_links")
    .select("owner_user_id")
    .eq("id", affiliateLinkId)
    .maybeSingle();
  if (!data) return false;
  return (data as { owner_user_id: string | null }).owner_user_id === ownerUserId;
}

export async function createLink(
  supabase: SupabaseClient,
  ownerUserId: string,
  input: WriteInput,
): Promise<{ ok: true; link: ShortLinkView } | { ok: false; error: string; status: number }> {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await supabase
    .from("short_links")
    .select("id", { count: "exact", head: true })
    .eq("owner_user_id", ownerUserId)
    .gte("created_at", since);
  if ((count ?? 0) >= CREATE_LIMIT)
    return {
      ok: false,
      error: "Too many links created this hour",
      status: 429,
    };

  const domain = await hostnameFor(supabase, input.domainId);
  if (!domain) return { ok: false, error: "Choose an active domain", status: 400 };
  if (!input.slug && !(await customDomain(supabase, input.domainId)))
    return {
      ok: false,
      error: "A short code is required on this domain",
      status: 400,
    };
  const createRole = await domainRole(supabase, ownerUserId, input.domainId);
  if (createRole === "manager")
    return {
      ok: false,
      error:
        "You can update the links already on this domain. Creating a new one needs permission to create links.",
      status: 403,
    };
  if (createRole !== "editor")
    return { ok: false, error: "Choose a domain you can edit", status: 403 };
  if (!(await affiliateOwned(supabase, ownerUserId, input.affiliateLinkId)))
    return {
      ok: false,
      error: "Choose an affiliate program you can use",
      status: 403,
    };
  const optInError = await assertOptInTarget(supabase, ownerUserId, input.optIn);
  if (optInError) return { ok: false, error: optInError, status: 400 };
  const urls = [
    input.destinationUrl,
    ...(input.expiredDestinationUrl ? [input.expiredDestinationUrl] : []),
    ...(input.optIn.embedUrl ? [input.optIn.embedUrl] : []),
    ...(input.optIn.sparkloopUrl ? [input.optIn.sparkloopUrl] : []),
    ...input.devices.map((d) => d.destinationUrl),
    ...input.items.map((i) => i.url).filter((u): u is string => Boolean(u)),
    ...input.socials.map((row) => row.url),
    ...input.socials.map((row) => row.imageUrl).filter((url): url is string => Boolean(url)),
  ];
  for (const url of urls) {
    const reason = await assertDestinationAllowed(supabase, url);
    if (reason) return { ok: false, error: reason, status: 400 };
  }
  const { data, error } = await supabase
    .from("short_links")
    .insert({
      owner_user_id: ownerUserId,
      domain_id: input.domainId,
      group_key: domain.groupKey,
      slug: input.slug,
      destination_url: input.destinationUrl,
      mode: input.mode,
      title: input.title,
      intro: input.intro,
      disclosure: input.disclosure,
      share_image_url: input.shareImageUrl,
      affiliate_link_id: input.affiliateLinkId,
      enabled: input.enabled,
      expires_at: input.expiresAt,
      expired_destination_url: input.expiredDestinationUrl,
      visit_ttl_amount: input.visitTtl?.amount ?? null,
      visit_ttl_unit: input.visitTtl?.unit ?? null,
      password_hash: input.password ? hashLinkPassword(input.password) : null,
      opt_in_mode: input.optIn.mode,
      opt_in_provider: input.optIn.provider,
      opt_in_target_id: input.optIn.targetId,
      opt_in_fields: input.optIn.fields,
      opt_in_embed_url: input.optIn.embedUrl,
      opt_in_sparkloop_script: null,
      opt_in_sparkloop_id: input.optIn.sparkloopId,
      opt_in_sparkloop_url: input.optIn.sparkloopUrl,
      social_style: input.socials.length > 0 ? input.socialStyle : null,
      social_links: input.socials,
      page_theme: input.pageTheme ?? null,
    })
    .select("*")
    .single();
  if (error || !data) {
    if (error?.code === "23505")
      return {
        ok: false,
        error: "That short code is already taken on this domain",
        status: 409,
      };
    return {
      ok: false,
      error: error?.message ?? "Could not create the link",
      status: 500,
    };
  }
  const row = data as LinkRow;
  await replaceChildren(supabase, row.id, input);
  const loaded = await loadOwnedLink(supabase, row.id, ownerUserId);
  if (!loaded) return { ok: false, error: "Could not read the new link", status: 500 };
  return { ok: true, link: loaded.view };
}

export async function updateLink(
  supabase: SupabaseClient,
  ownerUserId: string,
  id: string,
  input: WriteInput,
): Promise<{ ok: true; link: ShortLinkView } | { ok: false; error: string; status: number }> {
  const existing = await loadOwnedLink(supabase, id, ownerUserId);
  if (!existing) return { ok: false, error: "Link not found", status: 404 };
  const domain = await hostnameFor(supabase, input.domainId);
  if (!domain) return { ok: false, error: "Choose an active domain", status: 400 };
  if (!input.slug && !(await customDomain(supabase, input.domainId)))
    return {
      ok: false,
      error: "A short code is required on this domain",
      status: 400,
    };
  if (input.domainId !== existing.row.domain_id) {
    const nextRole = await domainRole(supabase, ownerUserId, input.domainId);
    if (nextRole !== "editor")
      return {
        ok: false,
        error: "Choose a domain you can create links on",
        status: 403,
      };
  } else if (
    existing.row.owner_user_id !== ownerUserId &&
    !(await domainManageable(supabase, ownerUserId, input.domainId)) &&
    !(await linkSharedWith(supabase, ownerUserId, id))
  ) {
    return { ok: false, error: "Choose a domain you can edit", status: 403 };
  }
  const urls = [
    input.destinationUrl,
    ...(input.expiredDestinationUrl ? [input.expiredDestinationUrl] : []),
    ...(input.optIn.embedUrl ? [input.optIn.embedUrl] : []),
    ...(input.optIn.sparkloopUrl ? [input.optIn.sparkloopUrl] : []),
    ...input.devices.map((d) => d.destinationUrl),
    ...input.items.map((i) => i.url).filter((u): u is string => Boolean(u)),
    ...input.socials.map((row) => row.url),
    ...input.socials.map((row) => row.imageUrl).filter((url): url is string => Boolean(url)),
  ];
  for (const url of urls) {
    const reason = await assertDestinationAllowed(supabase, url);
    if (reason) return { ok: false, error: reason, status: 400 };
  }
  const optInError = await assertOptInTarget(supabase, existing.row.owner_user_id, input.optIn);
  if (optInError) return { ok: false, error: optInError, status: 400 };
  if (
    !(await affiliateOwned(
      supabase,
      ownerUserId,
      input.affiliateLinkId,
      existing.row.affiliate_link_id,
    ))
  )
    return {
      ok: false,
      error: "Choose an affiliate program you can use",
      status: 403,
    };
  const patch: Record<string, unknown> = {
    domain_id: input.domainId,
    group_key: domain.groupKey,
    slug: input.slug,
    destination_url: input.destinationUrl,
    mode: input.mode,
    title: input.title,
    intro: input.intro,
    disclosure: input.disclosure,
    share_image_url: input.shareImageUrl,
    affiliate_link_id: input.affiliateLinkId,
    enabled: input.enabled,
    expires_at: input.expiresAt,
    expired_destination_url: input.expiredDestinationUrl,
    visit_ttl_amount: input.visitTtl?.amount ?? null,
    visit_ttl_unit: input.visitTtl?.unit ?? null,
    opt_in_mode: input.optIn.mode,
    opt_in_provider: input.optIn.provider,
    opt_in_target_id: input.optIn.targetId,
    opt_in_fields: input.optIn.fields,
    opt_in_embed_url: input.optIn.embedUrl,
    opt_in_sparkloop_script: null,
    opt_in_sparkloop_id: input.optIn.sparkloopId,
    opt_in_sparkloop_url: input.optIn.sparkloopUrl,
    social_style: input.socials.length > 0 ? input.socialStyle : null,
    social_links: input.socials,
    updated_at: new Date().toISOString(),
  };
  if (input.pageTheme !== undefined) patch.page_theme = input.pageTheme;
  if (input.password === null) patch.password_hash = null;
  else if (typeof input.password === "string")
    patch.password_hash = hashLinkPassword(input.password);
  const { error } = await supabase.from("short_links").update(patch).eq("id", id);
  if (error) {
    if (error.code === "23505")
      return {
        ok: false,
        error: "That short code is already taken on this domain",
        status: 409,
      };
    return { ok: false, error: error.message, status: 500 };
  }
  await replaceChildren(supabase, id, input);
  const loaded = await loadOwnedLink(supabase, id, ownerUserId);
  if (!loaded) return { ok: false, error: "Could not read the link", status: 500 };
  return { ok: true, link: loaded.view };
}

export async function deleteLink(
  supabase: SupabaseClient,
  ownerUserId: string,
  id: string,
): Promise<boolean> {
  const existing = await loadOwnedLink(supabase, id, ownerUserId);
  if (!existing) return false;
  const { error, count } = await supabase
    .from("short_links")
    .delete({ count: "exact" })
    .eq("id", id);
  return !error && (count ?? 0) > 0;
}

export type PublicLink = {
  row: LinkRow;
  hostname: string;
  devices: DeviceRule[];
  items: LinkItem[];
  pixels: PixelInput[];
  webhooks: WebhookRow[];
};

export async function loadPublicLink(groupKey: string, slug: string): Promise<PublicLink | null> {
  const supabase = getServiceSupabase();
  const { data } = await supabase
    .from("short_links")
    .select("*")
    .eq("group_key", groupKey)
    .eq("slug", slug)
    .maybeSingle();
  if (!data) return null;
  const row = data as LinkRow;
  const [kids, hosts, hookRes] = await Promise.all([
    children(supabase, [row.id]),
    hostMap(supabase, [row.domain_id]),
    supabase.from("short_link_webhooks").select("event, device, url").eq("short_link_id", row.id),
  ]);
  return {
    row,
    hostname: hosts.get(row.domain_id) ?? "",
    devices: kids.devices.get(row.id) ?? [],
    items: kids.items.get(row.id) ?? [],
    pixels: kids.pixels.get(row.id) ?? [],
    webhooks: (hookRes.data ?? []).map((hook) => ({
      event: (hook as { event: "click" | "conversion" | "subscription" }).event,
      device: (hook as { device: DeviceClass | null }).device,
      url: String((hook as { url: string }).url),
    })),
  };
}

export async function recordClick(input: {
  linkId: string;
  referrerHost: string | null;
  country: string | null;
  device: string;
  source: "link" | "qr";
  ip: string;
  userAgent: string;
}): Promise<string> {
  const supabase = getServiceSupabase();
  const cid = randomBytes(9).toString("base64url");
  const day = new Date().toISOString().slice(0, 10);
  const visitorHash = createHash("sha256")
    .update(`${input.ip}|${input.userAgent}|${day}`)
    .digest("hex")
    .slice(0, 32);
  await supabase.from("short_link_clicks").insert({
    short_link_id: input.linkId,
    cid,
    referrer_host: input.referrerHost,
    country: input.country,
    device: input.device,
    source: input.source,
    visitor_hash: visitorHash,
  });
  return cid;
}

export async function recordCardClick(cid: string, itemId: string): Promise<boolean> {
  const supabase = getServiceSupabase();
  const { data: click } = await supabase
    .from("short_link_clicks")
    .select("id, short_link_id")
    .eq("cid", cid)
    .maybeSingle();
  if (!click) return false;
  const { data: item } = await supabase
    .from("short_link_items")
    .select("id")
    .eq("id", itemId)
    .eq("short_link_id", (click as { short_link_id: string }).short_link_id)
    .maybeSingle();
  if (!item) return false;
  const { error } = await supabase.from("short_link_card_clicks").insert({
    click_id: (click as { id: string }).id,
    item_id: itemId,
  });
  return !error;
}

const postbackHits = new Map<string, number[]>();

export function postbackAllowed(token: string): boolean {
  const now = Date.now();
  const recent = (postbackHits.get(token) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 60) {
    postbackHits.set(token, recent);
    return false;
  }
  recent.push(now);
  postbackHits.set(token, recent);
  return true;
}

export async function recordConversion(input: {
  token: string;
  cid: string | null;
  amount: number | null;
  currency: string | null;
  txid: string | null;
}): Promise<{ ok: true; duplicate: boolean } | { ok: false; status: number }> {
  if (!postbackAllowed(input.token)) return { ok: false, status: 429 };
  const supabase = getServiceSupabase();
  const { data: link } = await supabase
    .from("short_links")
    .select("id")
    .eq("postback_token", input.token)
    .maybeSingle();
  if (!link) return { ok: false, status: 404 };
  const linkId = String((link as { id: string }).id);
  if (input.txid) {
    const { data: existing } = await supabase
      .from("short_link_conversions")
      .select("id")
      .eq("short_link_id", linkId)
      .eq("txid", input.txid)
      .maybeSingle();
    if (existing) return { ok: true, duplicate: true };
  }
  let clickId: string | null = null;
  if (input.cid) {
    const { data: click } = await supabase
      .from("short_link_clicks")
      .select("id")
      .eq("cid", input.cid)
      .eq("short_link_id", linkId)
      .maybeSingle();
    clickId = click ? String((click as { id: string }).id) : null;
  }
  const { error } = await supabase.from("short_link_conversions").insert({
    short_link_id: linkId,
    click_id: clickId,
    amount: input.amount,
    currency: input.currency,
    txid: input.txid,
  });
  if (error?.code === "23505") return { ok: true, duplicate: true };
  if (error) return { ok: false, status: 500 };
  return { ok: true, duplicate: false };
}

export async function recordSubscriber(
  supabase: SupabaseClient,
  linkId: string,
  provider: "highlevel" | "beehiiv",
  email: string,
): Promise<void> {
  const emailHash = createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
  await supabase.from("short_link_subscribers").upsert(
    {
      short_link_id: linkId,
      provider,
      email_hash: emailHash,
    },
    { onConflict: "short_link_id,email_hash", ignoreDuplicates: true },
  );
}

export async function linkStats(
  supabase: SupabaseClient,
  linkId: string,
  from: string | null,
  to: string | null,
) {
  let clicks = supabase
    .from("short_link_clicks")
    .select("id, created_at, country, device, source, visitor_hash")
    .eq("short_link_id", linkId);
  let conversions = supabase
    .from("short_link_conversions")
    .select("amount, created_at, click_id")
    .eq("short_link_id", linkId);
  if (from) {
    clicks = clicks.gte("created_at", from);
    conversions = conversions.gte("created_at", from);
  }
  if (to) {
    clicks = clicks.lte("created_at", to);
    conversions = conversions.lte("created_at", to);
  }
  let subscriberQuery = supabase
    .from("short_link_subscribers")
    .select("created_at")
    .eq("short_link_id", linkId);
  if (from) subscriberQuery = subscriberQuery.gte("created_at", from);
  if (to) subscriberQuery = subscriberQuery.lte("created_at", to);
  const [clickRes, convRes, itemRes, subRes, linkRow] = await Promise.all([
    clicks.limit(10000),
    conversions.limit(10000),
    supabase.from("short_link_items").select("id, title").eq("short_link_id", linkId),
    subscriberQuery.limit(10000),
    supabase
      .from("short_links")
      .select("owner_user_id, opt_in_mode, opt_in_provider, opt_in_target_id")
      .eq("id", linkId)
      .maybeSingle(),
  ]);
  const clickRows = clickRes.data ?? [];
  const clickIds = clickRows.map((row) => String((row as { id: string }).id));
  let cardRows: Array<{ item_id: string }> = [];
  if (clickIds.length > 0) {
    const { data } = await supabase
      .from("short_link_card_clicks")
      .select("item_id")
      .in("click_id", clickIds);
    cardRows = (data ?? []) as Array<{ item_id: string }>;
  }
  const byDay = new Map<string, { clicks: number; conversions: number; subscribers: number }>();
  const byHour = new Map<string, { clicks: number; conversions: number; subscribers: number }>();
  const byCountry = new Map<string, number>();
  const byDevice = new Map<string, { clicks: number; conversions: number; subscribers: number }>();
  const bySource = new Map<string, number>();
  const uniques = new Set<string>();
  const clickDevice = new Map<string, string>();
  const bump = (
    map: Map<string, { clicks: number; conversions: number; subscribers: number }>,
    key: string,
    field: "clicks" | "conversions" | "subscribers",
  ) => {
    const row = map.get(key) ?? { clicks: 0, conversions: 0, subscribers: 0 };
    row[field] += 1;
    map.set(key, row);
  };
  for (const row of clickRows) {
    const rec = row as {
      id: string;
      created_at: string;
      country: string | null;
      device: string | null;
      source: string;
      visitor_hash: string | null;
    };
    const day = rec.created_at.slice(0, 10);
    const hour = rec.created_at.slice(0, 13);
    bump(byDay, day, "clicks");
    bump(byHour, hour, "clicks");
    const country = rec.country || "unknown";
    byCountry.set(country, (byCountry.get(country) ?? 0) + 1);
    const device = rec.device || "unknown";
    bump(byDevice, device, "clicks");
    clickDevice.set(String(rec.id), device);
    bySource.set(rec.source, (bySource.get(rec.source) ?? 0) + 1);
    if (rec.visitor_hash) uniques.add(rec.visitor_hash);
  }
  for (const row of convRes.data ?? []) {
    const rec = row as {
      created_at: string;
      click_id: string | null;
    };
    bump(byDay, rec.created_at.slice(0, 10), "conversions");
    bump(byHour, rec.created_at.slice(0, 13), "conversions");
    const device = rec.click_id ? clickDevice.get(rec.click_id) : null;
    if (device) bump(byDevice, device, "conversions");
  }
  const titles = new Map<string, string>();
  for (const row of itemRes.data ?? [])
    titles.set(String((row as { id: string }).id), String((row as { title: string }).title ?? ""));
  const byCard = new Map<string, number>();
  for (const row of cardRows) byCard.set(row.item_id, (byCard.get(row.item_id) ?? 0) + 1);
  let amount = 0;
  for (const row of convRes.data ?? []) {
    const value = Number((row as { amount: number | null }).amount);
    if (Number.isFinite(value)) amount += value;
  }
  const pack = (map: Map<string, number>) =>
    [...map.entries()].map(([key, clicks]) => ({ key, clicks }));
  const subscriberRows = (subRes.data ?? []) as Array<{ created_at: string }>;
  for (const row of subscriberRows) {
    bump(byDay, row.created_at.slice(0, 10), "subscribers");
  }
  let beehiivSubscribers: number | null = null;
  let beehiivSubscribersPartial = false;
  const link = linkRow.data as {
    owner_user_id?: string;
    opt_in_mode?: string | null;
    opt_in_provider?: string | null;
    opt_in_target_id?: string | null;
  } | null;
  if (
    link?.owner_user_id &&
    link.opt_in_provider === "beehiiv" &&
    link.opt_in_target_id &&
    link.opt_in_mode !== "off"
  ) {
    const matched = await beehiivSubscribersForLink(
      link.owner_user_id,
      link.opt_in_target_id,
      linkId,
    );
    if (matched) {
      beehiivSubscribers = matched.count;
      beehiivSubscribersPartial = matched.partial;
    }
  }
  const packBoth = (
    map: Map<string, { clicks: number; conversions: number; subscribers?: number }>,
  ) =>
    [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => ({ key, ...value }));
  return {
    clicks: clickRows.length,
    uniques: uniques.size,
    conversions: (convRes.data ?? []).length,
    subscribers: subscriberRows.length,
    beehiivSubscribers,
    beehiivSubscribersPartial,
    amount,
    byDay: packBoth(byDay).map((row) => ({
      date: row.key,
      clicks: row.clicks,
      conversions: row.conversions,
      subscribers: row.subscribers ?? 0,
    })),
    byHour: packBoth(byHour).map((row) => ({
      hour: row.key,
      clicks: row.clicks,
      conversions: row.conversions,
    })),
    byCountry: pack(byCountry).map((row) => ({
      country: row.key,
      clicks: row.clicks,
    })),
    byDevice: packBoth(byDevice).map((row) => ({
      device: row.key,
      clicks: row.clicks,
      conversions: row.conversions,
    })),
    bySource: pack(bySource).map((row) => ({
      source: row.key,
      clicks: row.clicks,
    })),
    byCard: [...byCard.entries()].map(([itemId, clicks]) => ({
      itemId,
      title: titles.get(itemId) ?? "",
      clicks,
    })),
  };
}

/** Custom domains this person owns, then the ones shared with them. */
export async function listDomains(supabase: SupabaseClient, ownerUserId: string) {
  const { data: custom } = await supabase
    .from("link_domains")
    .select("id, hostname, kind, status, group_key, verification")
    .eq("kind", "custom")
    .eq("owner_user_id", ownerUserId);
  const access = await domainAccessMap(supabase, ownerUserId);
  const ownedIds = new Set((custom ?? []).map((row) => String((row as { id: string }).id)));
  // domainAccessMap includes every domain this person owns; those are listed
  // above, so this pull is the shares from someone else.
  const sharedIds = [...access.keys()].filter((id) => !ownedIds.has(id));
  const { data: sharedRows } = sharedIds.length
    ? await supabase
        .from("link_domains")
        .select("id, hostname, kind, status, group_key, verification, owner_user_id")
        .in("id", sharedIds)
        .eq("kind", "custom")
    : { data: [] };
  const shared = sharedRows ?? [];
  const stamp = (rows: unknown[] | null, owned: boolean, canEdit: boolean, canManage: boolean) =>
    (rows ?? []).map((row) => ({
      ...(row as Record<string, unknown>),
      owned,
      canEdit,
      canManage,
    }));
  return [
    ...stamp(custom ?? [], true, true, true),
    ...shared.map((row) => {
      const domain = { ...(row as Record<string, unknown>) };
      delete domain.owner_user_id;
      const role = access.get(String(domain.id));
      return {
        ...domain,
        owned: false,
        canEdit: role === "editor",
        canManage: role === "editor" || role === "manager",
      };
    }),
  ];
}

export function domainHostnameOk(raw: unknown): string | null {
  return cleanHostname(raw);
}
