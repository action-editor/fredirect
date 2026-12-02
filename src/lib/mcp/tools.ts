/** The f(Redirect) MCP tools: links, domains, audiences and sharing. Served by app/api/mcp/route.ts. */
import { audienceFields, audienceStatus, saveAudienceKey } from "@/lib/short-links/audience";
import { FORWARD_HOST, LINK_ZONE } from "@/site.config";
import { PIXEL_PROVIDERS } from "@/lib/short-links/rules";
import { SOCIAL_PLATFORMS } from "@/lib/short-links/social";
import {
  createLink,
  deleteLink,
  linkStats,
  listDomains,
  listLinks,
  loadOwnedLink,
  parseWriteBody,
  updateLink,
} from "@/lib/short-links/store";
import type { SupabaseClient } from "@supabase/supabase-js";

/** An error the caller should see, with an HTTP-like status. */
export class McpToolError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "McpToolError";
    this.status = status;
  }
}

export type ToolContext = { userId: string; supabase: SupabaseClient };

export type ToolDef = {
  name: string;
  description: string;
  runtime: "server";
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  handler: (args: Record<string, unknown>, ctx: ToolContext) => Promise<unknown>;
};

const resultSchema = {
  type: "object" as const,
  additionalProperties: true,
};

const deviceSchema = {
  type: "object",
  description: "A different address for one device.",
  properties: {
    device: { type: "string", enum: ["mobile", "tablet", "desktop", "agent"] },
    destinationUrl: {
      type: "string",
      description: "http or https address for this device.",
    },
    expiresAt: {
      type: "string",
      description:
        "ISO time. After this, this device uses the link's main destinationUrl. Omit it when visitTtl is set.",
    },
    visitTtl: {
      type: "object",
      description:
        "Per visitor, from that browser's first open on this device. After it, this device uses destinationUrl.",
      properties: {
        amount: { type: "integer", minimum: 1, maximum: 999 },
        unit: {
          type: "string",
          enum: ["hours", "days", "weeks", "months"],
        },
      },
    },
    visitExpiresAt: {
      type: "string",
      description:
        "ISO time. After this, this device is expired and goes to expiredDestinationUrl.",
    },
  },
  required: ["device", "destinationUrl"],
};

const linkFields = {
  mode: { type: "string", enum: ["redirect", "bonus"], default: "redirect" },
  expiresAt: {
    type: "string",
    description:
      "ISO time when the link expires for everyone at once. Omit it to use visitTtl or to leave the link up.",
  },
  visitTtl: {
    type: "object",
    description: "Per visitor, from that browser's first open. Use this or expiresAt, not both.",
    properties: {
      amount: { type: "integer", minimum: 1, maximum: 999 },
      unit: {
        type: "string",
        enum: ["hours", "days", "weeks", "months"],
      },
    },
  },
  webhooks: {
    type: "object",
    description:
      "https URLs. Each POST has cid, device, country, ip. all: every click; mobile/tablet/desktop/agent: that device; conversion: sales; subscription: signups + fields.",
    properties: {
      all: { type: "string" },
      mobile: { type: "string" },
      tablet: { type: "string" },
      desktop: { type: "string" },
      agent: { type: "string" },
      conversion: { type: "string" },
      subscription: { type: "string" },
    },
  },
  expiredDestinationUrl: {
    type: "string",
    description:
      "http or https address people go to after the link expires. Omit it to show an expired page.",
  },
  devices: {
    type: "array",
    description:
      "Optional per-device addresses. Omit the array and every device uses destinationUrl.",
    items: deviceSchema,
  },
  title: { type: "string" },
  intro: { type: "string" },
  disclosure: { type: "string" },
  shareImageUrl: { type: "string" },
  affiliateLinkId: {
    type: "string",
    description: "An affiliate program this account owns. Its URL is the destination.",
  },
  enabled: { type: "boolean" },
  password: {
    type: "string",
    description:
      "4–80 characters. People must enter it before the redirect. Empty string removes it.",
  },
  pixels: {
    type: "array",
    description: "Tracking pixels: { provider, pixelId, label }. label is for google_ads only.",
    items: {
      type: "object",
      properties: { provider: { type: "string", enum: [...PIXEL_PROVIDERS] } },
      additionalProperties: true,
    },
  },
  items: {
    type: "array",
    description:
      "Bonus-page cards: { kind, title, body, url, imageUrl, videoUrl, openIn }. A link card needs url.",
    items: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["text", "link"], default: "text" },
        openIn: {
          type: ["string", "null"],
          enum: ["iframe", "page", "tab", null],
          default: "iframe",
        },
      },
      additionalProperties: true,
    },
  },
  socialStyle: {
    type: "string",
    enum: ["logos", "logos_names", "avatars_names"],
    default: "logos",
    description:
      "Social row above the offer frame: logos = platform icons, logos_names adds the name, avatars_names = imageUrl as logo plus the name.",
  },
  socials: {
    type: "array",
    maxItems: 24,
    description: "Bonus-page social profiles: { platform, url, name, imageUrl }.",
    items: {
      type: "object",
      properties: {
        platform: {
          type: "string",
          enum: SOCIAL_PLATFORMS.map(([id]) => id),
        },
      },
      additionalProperties: true,
    },
  },
  pageTheme: {
    type: ["object", "null"],
    description:
      "Bonus page look; null clears, omit keeps. #rrggbb background, text, muted, card, border, button, buttonText; headingFont, bodyFont; headingSize 14-64, bodySize 12-28.",
    additionalProperties: true,
  },
  optIn: {
    type: "object",
    description:
      "Signup before the redirect. form: provider, targetId (link_audience), fields (email, first_name, last_name, phone, cf:<field>). embed: https embedUrl. off removes it.",
    properties: {
      mode: { type: "string", enum: ["off", "form", "embed"], default: "off" },
      provider: { type: "string", enum: ["highlevel", "beehiiv"] },
      targetId: { type: "string" },
      fields: { type: "array", items: { type: "string" } },
      embedUrl: { type: "string" },
      sparkloopScript: {
        type: "string",
        description:
          "Paste from SparkLoop Settings → Script, or pass sparkloopId. Only the account id is stored.",
      },
      sparkloopId: { type: "string" },
      sparkloopUrl: {
        type: "string",
        description:
          "https redirect URL set in SparkLoop. After opt-in this tab opens it and the destination opens in a new tab.",
      },
    },
  },
};

async function requireLinks(userId: string): Promise<void> {
  const { shortLinkSession } = await import("@/lib/short-links/product-access");
  const session = await shortLinkSession(userId);
  if (!session.allowed) throw new McpToolError("This account cannot edit links", 403);
}

function writeBody(args: Record<string, unknown>, domainRequired: boolean) {
  const parsed = parseWriteBody(args);
  if (!parsed.ok) throw new McpToolError(parsed.error);
  if (domainRequired && !parsed.value.domainId) throw new McpToolError("domainId is required");
  return parsed.value;
}

export const linkTools: ToolDef[] = [
  {
    name: "link_list",
    description:
      "List this account's short links, including public URL, destination, mode, and expiration. Call link_domains for the domainId values used by link_create.",
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    outputSchema: resultSchema,
    handler: async (_args, ctx) => {
      await requireLinks(ctx.userId);
      const links = await listLinks(ctx.supabase, { ownerUserId: ctx.userId });
      return { links };
    },
  },
  {
    name: "link_get",
    description:
      "Read one short link this account owns, including devices, cards, socials, pixels, webhooks, expiry, password, opt-in, qrTarget, and qrImageUrl. qrImageUrl is the public PNG of the QR code.",
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Link id from link_list." },
      },
      required: ["id"],
    },
    outputSchema: resultSchema,
    handler: async (args, ctx) => {
      await requireLinks(ctx.userId);
      const id = typeof args.id === "string" ? args.id : "";
      const loaded = await loadOwnedLink(ctx.supabase, id, ctx.userId);
      if (!loaded) throw new McpToolError("Link not found", 404);
      return { link: loaded.view };
    },
  },
  {
    name: "link_qr",
    description:
      "QR code for a short link this account can manage. Returns publicUrl for the call to action, qrTarget (the same link with src=qr so a scan counts as a QR visit), and imageUrl, a public PNG. Put imageUrl in a video, a post or print; keep the written call to action pointed at publicUrl.",
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Link id from link_list." },
      },
      required: ["id"],
    },
    outputSchema: resultSchema,
    handler: async (args, ctx) => {
      await requireLinks(ctx.userId);
      const id = typeof args.id === "string" ? args.id : "";
      const loaded = await loadOwnedLink(ctx.supabase, id, ctx.userId);
      if (!loaded) throw new McpToolError("Link not found", 404);
      return {
        id: loaded.view.id,
        publicUrl: loaded.view.publicUrl,
        qrTarget: loaded.view.qrTarget,
        imageUrl: loaded.view.qrImageUrl,
      };
    },
  },
  {
    name: "link_domains",
    description:
      "List hostnames this account can publish a short link on. Use an id as domainId in link_create.",
    runtime: "server",
    inputSchema: { type: "object", properties: {} },
    outputSchema: resultSchema,
    handler: async (_args, ctx) => {
      await requireLinks(ctx.userId);
      const domains = await listDomains(ctx.supabase, ctx.userId);
      return { domains };
    },
  },
  {
    name: "link_create",
    description:
      "Create a short link: domainId (from link_domains) and destinationUrl (http or https). Empty slug uses the domain or subdomain by itself. devices[] give mobile, tablet, desktop, or agent their own address. Expire with expiresAt (everyone, fixed time) or visitTtl (per visitor); expiredDestinationUrl is where people go after. password gates the redirect. webhooks POST clicks, signups, and sales. optIn asks for a signup first. items and socials fill the bonus page. Call link_qr for the QR code image.",
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: {
        domainId: { type: "string" },
        slug: { type: "string" },
        destinationUrl: { type: "string" },
        ...linkFields,
      },
      required: ["domainId", "destinationUrl"],
      additionalProperties: true,
    },
    outputSchema: resultSchema,
    handler: async (args, ctx) => {
      await requireLinks(ctx.userId);
      const body = writeBody(args, true);
      const created = await createLink(ctx.supabase, ctx.userId, {
        ...body,
        domainId: body.domainId as string,
      });
      if (!created.ok) throw new McpToolError(created.error, created.status);
      return { link: created.link };
    },
  },
  {
    name: "link_update",
    description:
      "Replace a short link this account owns. Pass id plus the same fields as link_create, including devices, expiresAt, and expiredDestinationUrl. Omitted optional fields are cleared.",
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        domainId: { type: "string" },
        slug: { type: "string" },
        destinationUrl: { type: "string" },
        ...linkFields,
      },
      required: ["id", "domainId", "destinationUrl"],
      additionalProperties: true,
    },
    outputSchema: resultSchema,
    handler: async (args, ctx) => {
      await requireLinks(ctx.userId);
      const id = typeof args.id === "string" ? args.id : "";
      const body = writeBody(args, true);
      const updated = await updateLink(ctx.supabase, ctx.userId, id, {
        ...body,
        domainId: body.domainId as string,
      });
      if (!updated.ok) throw new McpToolError(updated.error, updated.status);
      return { link: updated.link };
    },
  },
  {
    name: "link_delete",
    description: "Delete a short link this account owns.",
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
    outputSchema: resultSchema,
    handler: async (args, ctx) => {
      await requireLinks(ctx.userId);
      const id = typeof args.id === "string" ? args.id : "";
      const ok = await deleteLink(ctx.supabase, ctx.userId, id);
      if (!ok) throw new McpToolError("Link not found", 404);
      return { deleted: true, id };
    },
  },
  {
    name: "link_stats",
    description:
      "Statistics for a short link this account can manage. Returns clicks, uniques, subscribers (opt-in form signups), beehiivSubscribers (beehiiv subscriptions tagged fredirect- and this link id; ad utm tags are left as the visitor arrived with them), conversions, amount, and breakdowns byDay, byHour, byDevice, byCountry, bySource, and byCard. Optional from and to are ISO times.",
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        from: { type: "string" },
        to: { type: "string" },
      },
      required: ["id"],
    },
    outputSchema: resultSchema,
    handler: async (args, ctx) => {
      await requireLinks(ctx.userId);
      const id = typeof args.id === "string" ? args.id : "";
      const owned = await loadOwnedLink(ctx.supabase, id, ctx.userId);
      if (!owned) throw new McpToolError("Link not found", 404);
      const from = typeof args.from === "string" ? args.from : null;
      const to = typeof args.to === "string" ? args.to : null;
      const stats = await linkStats(ctx.supabase, id, from, to);
      return stats;
    },
  },
  {
    name: "link_audience",
    description:
      "HighLevel sub-accounts and beehiiv publications this account can send an opt-in to. Omit targetId to list them. Pass provider and targetId to list form fields (cf:<id> values for optIn.fields). Pass provider beehiiv and apiKey to save a beehiiv key. Pass provider highlevel, apiKey, and locationId to save a private integration token.",
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: {
        provider: { type: "string", enum: ["highlevel", "beehiiv"] },
        targetId: { type: "string" },
        apiKey: { type: "string" },
        locationId: { type: "string" },
      },
    },
    outputSchema: resultSchema,
    handler: async (args, ctx) => {
      await requireLinks(ctx.userId);
      const provider = args.provider;
      const apiKey = typeof args.apiKey === "string" ? args.apiKey : "";
      if (apiKey && (provider === "beehiiv" || provider === "highlevel")) {
        const saved = await saveAudienceKey(
          ctx.supabase,
          ctx.userId,
          provider,
          apiKey,
          provider === "highlevel" && typeof args.locationId === "string" ? args.locationId : null,
        );
        if (!saved.ok) throw new McpToolError(saved.error, 400);
      }
      const targetId = typeof args.targetId === "string" ? args.targetId : "";
      if (
        (provider === "highlevel" || provider === "beehiiv") &&
        /^[A-Za-z0-9_-]{1,80}$/.test(targetId)
      ) {
        const fields = await audienceFields(ctx.supabase, ctx.userId, provider, targetId);
        return { fields };
      }
      return audienceStatus(ctx.supabase, ctx.userId);
    },
  },
  {
    name: "link_add_domain",
    description: `Add a hostname this account can publish links on. A free name such as yourname.${LINK_ZONE} is live at once. Any other domain is forwarded: in a connected Cloudflare zone (or one shared as editor) the redirect rule is written for you; otherwise records says what to set up. A hostname in someone else's Cloudflare account is refused until they share it.`,
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: {
        hostname: {
          type: "string",
          description: "Apex or subdomain, such as go.example.com.",
        },
      },
      required: ["hostname"],
    },
    outputSchema: resultSchema,
    handler: async (args, ctx) => {
      await requireLinks(ctx.userId);
      const { addCustomDomain } = await import("@/lib/short-links/domain-access");
      const added = await addCustomDomain({
        userId: ctx.userId,
        hostname: typeof args.hostname === "string" ? args.hostname : "",
      });
      if (!added.ok) throw new McpToolError(added.error, added.status);
      return {
        domain: added.domain,
        records: added.records,
        dns: added.dns,
      };
    },
  },
  {
    name: "link_check_domain",
    description: `Check whether a domain this account owns is answering: a forwarded domain is active once it redirects to ${FORWARD_HOST}. Returns status active or pending, plus what is still required.`,
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: {
        domainId: { type: "string" },
      },
      required: ["domainId"],
    },
    outputSchema: resultSchema,
    handler: async (args, ctx) => {
      await requireLinks(ctx.userId);
      const id = typeof args.domainId === "string" ? args.domainId : "";
      const { data } = await ctx.supabase
        .from("link_domains")
        .select("id, hostname, kind")
        .eq("id", id)
        .eq("owner_user_id", ctx.userId)
        .maybeSingle();
      if (!data || data.kind !== "custom") throw new McpToolError("Domain not found", 404);
      const { checkDomainForwarding } = await import("@/lib/short-links/domain-access");
      const { rememberCustomHost } = await import("@/lib/short-links/hosts");
      const hostname = String(data.hostname);
      const checked = await checkDomainForwarding(hostname);
      const status = checked.verified ? "active" : "pending";
      await ctx.supabase
        .from("link_domains")
        .update({
          status,
          verification: checked.records,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);
      rememberCustomHost(hostname, checked.verified ? hostname : null);
      return { status, records: checked.records };
    },
  },
  {
    name: "link_publish_dns",
    description: `Set up (or repair) forwarding for a domain in a connected or shared Cloudflare account: a proxied placeholder record and one redirect rule to ${FORWARD_HOST}. A name that already points somewhere else is left unchanged.`,
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: {
        domainId: { type: "string" },
      },
      required: ["domainId"],
    },
    outputSchema: resultSchema,
    handler: async (args, ctx) => {
      await requireLinks(ctx.userId);
      const id = typeof args.domainId === "string" ? args.domainId : "";
      const { data } = await ctx.supabase
        .from("link_domains")
        .select("id, hostname, kind")
        .eq("id", id)
        .maybeSingle();
      const { domainWritable, dnsConnectionFor } = await import("@/lib/short-links/domain-access");
      if (!data || data.kind !== "custom" || !(await domainWritable(ctx.supabase, ctx.userId, id)))
        throw new McpToolError("Domain not found", 404);
      const hostname = String(data.hostname);
      const { isLinkZoneHost } = await import("@/lib/short-links/link-hosting");
      if (isLinkZoneHost(hostname)) return { published: true, written: 0 };
      const connectionId = await dnsConnectionFor(ctx.userId, hostname);
      if (!connectionId) throw new McpToolError("Connect Cloudflare before publishing DNS", 409);
      const { forwardLinkDomainForConnection } = await import("@/integrations/cloudflare");
      const dns = await forwardLinkDomainForConnection(connectionId, hostname);
      if (!dns?.published) throw new McpToolError(dns?.error || "Could not set up forwarding", 502);
      await ctx.supabase
        .from("link_domains")
        .update({ status: "active", verification: [], updated_at: new Date().toISOString() })
        .eq("id", id);
      const { rememberCustomHost } = await import("@/lib/short-links/hosts");
      rememberCustomHost(hostname, hostname);
      return { published: true, written: dns.written };
    },
  },
  {
    name: "domain_invite",
    description:
      "Create a one-time invite link for a custom domain this account owns. role manager can update existing links. role editor can also create new links.",
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: {
        domainId: {
          type: "string",
          description: "Custom domain id from link_domains.",
        },
        role: {
          type: "string",
          enum: ["manager", "editor"],
          default: "manager",
          description: "manager updates existing links. editor can also create links.",
        },
      },
      required: ["domainId"],
    },
    outputSchema: resultSchema,
    handler: async (args, ctx) => {
      await requireLinks(ctx.userId);
      const { mintDomainInvite } = await import("@/lib/short-links/domain-access");
      const domainId = typeof args.domainId === "string" ? args.domainId : "";
      const { parseShareRole } = await import("@/lib/short-links/domain-access");
      const role = parseShareRole(args.role) ?? "manager";
      const invite = await mintDomainInvite(ctx.userId, domainId, role);
      if (!invite.ok) throw new McpToolError(invite.error, invite.status);
      return { url: invite.url };
    },
  },
  {
    name: "zone_invite",
    description:
      "Create a one-time invite for one domain in a connected Cloudflare account. role manager shares the links that already exist. role editor can also create links and add hostnames under that domain.",
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: {
        zoneId: {
          type: "string",
          description: "Cloudflare zone id from the share panel.",
        },
        role: { type: "string", enum: ["manager", "editor"], default: "manager" },
      },
      required: ["zoneId"],
    },
    outputSchema: resultSchema,
    handler: async (args, ctx) => {
      await requireLinks(ctx.userId);
      const { mintZoneInvite, parseShareRole } = await import("@/lib/short-links/domain-access");
      const zoneId = typeof args.zoneId === "string" ? args.zoneId : "";
      const role = parseShareRole(args.role) ?? "manager";
      const invite = await mintZoneInvite(ctx.userId, zoneId, role);
      if (!invite.ok) throw new McpToolError(invite.error, invite.status);
      return { url: invite.url };
    },
  },
  {
    name: "cloudflare_invite",
    description:
      "Create a one-time invite for one connected Cloudflare account. connectionId chooses which account when more than one is connected. role editor can add domains in that account. role manager can update existing links on those domains and cannot create new ones.",
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: {
        connectionId: { type: "string" },
        role: { type: "string", enum: ["manager", "editor"], default: "manager" },
      },
      required: ["connectionId"],
    },
    outputSchema: resultSchema,
    handler: async (args, ctx) => {
      await requireLinks(ctx.userId);
      const { mintCloudflareInvite, parseShareRole } =
        await import("@/lib/short-links/domain-access");
      const connectionId = typeof args.connectionId === "string" ? args.connectionId : "";
      const role = parseShareRole(args.role) ?? "manager";
      const invite = await mintCloudflareInvite(ctx.userId, connectionId, role);
      if (!invite.ok) throw new McpToolError(invite.error, invite.status);
      return { url: invite.url };
    },
  },
  {
    name: "access_set_role",
    description:
      "Change or remove share access on a Cloudflare account or one of its domains. The person who connected the account can set role to manager or editor, or pass role null to remove access. This does not change DNS.",
    runtime: "server",
    inputSchema: {
      type: "object",
      properties: {
        scope: { type: "string", enum: ["account", "zone"] },
        id: {
          type: "string",
          description: "connectionId when scope is account, zoneId when scope is zone.",
        },
        userId: { type: "string" },
        role: {
          type: "string",
          enum: ["manager", "editor"],
          description: "Omit role to remove this person's access.",
        },
      },
      required: ["scope", "id", "userId"],
    },
    outputSchema: resultSchema,
    handler: async (args, ctx) => {
      await requireLinks(ctx.userId);
      const { parseShareRole, setConnectionShare, setZoneShare } =
        await import("@/lib/short-links/domain-access");
      const scope = args.scope === "zone" ? "zone" : "account";
      const id = typeof args.id === "string" ? args.id : "";
      const memberId = typeof args.userId === "string" ? args.userId : "";
      const role = args.role == null ? null : parseShareRole(args.role);
      if (args.role != null && !role) throw new McpToolError("Unknown role", 400);
      const saved =
        scope === "zone"
          ? await setZoneShare(ctx.userId, id, memberId, role)
          : await setConnectionShare(ctx.userId, id, memberId, role);
      if (!saved.ok) throw new McpToolError(saved.error, saved.status);
      return { ok: true };
    },
  },
];
