import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_ORIGIN } from "@/site.config";
import {
  type CloudflareZone,
  cloudflareTokenForConnection,
  connectionTokens,
  findCloudflareZone,
  listCloudflareZones,
  forwardLinkDomainForConnection,
  unforwardLinkDomainForConnection,
} from "@/integrations/cloudflare";
import { generateInviteToken } from "@/lib/auth/invite-token";
import { rememberCustomHost } from "@/lib/short-links/hosts";
import { cleanHostname } from "@/lib/short-links/rules";
import {
  domainForwards,
  forwardInstructions,
  isLinkZoneHost,
  linkZoneHostProblem,
} from "@/lib/short-links/link-hosting";
import { attachSaasHostname, detachSaasHostname, saasHostnameState } from "@/lib/short-links/saas";
import { getServiceSupabase } from "@/lib/supabase/service";
import { isAppAdmin } from "@/lib/auth/admin";

const DENY = "That domain is in another Cloudflare account. Ask them for an invite.";

export type ShareRole = "viewer" | "manager" | "editor";

export function parseShareRole(raw: unknown): ShareRole | null {
  if (raw === "viewer" || raw === "manager" || raw === "editor") return raw;
  return null;
}

export function roleCanCreate(role: ShareRole | null): boolean {
  return role === "editor";
}

export function roleCanManage(role: ShareRole | null): boolean {
  return role === "editor" || role === "manager";
}

export function hostnameUnderApex(hostname: string, apex: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  const zone = apex.trim().toLowerCase().replace(/\.$/, "");
  return host === zone || host.endsWith(`.${zone}`);
}

type ZoneRow = {
  id: string;
  zone_id: string;
  apex: string;
  owner_user_id: string;
  connection_id: string | null;
};

async function zonesCovering(supabase: SupabaseClient, hostname: string): Promise<ZoneRow[]> {
  const { data } = await supabase
    .from("cloudflare_zones")
    .select("id, zone_id, apex, owner_user_id, connection_id");
  return ((data ?? []) as ZoneRow[]).filter((row) => hostnameUnderApex(hostname, row.apex));
}

async function shareOn(
  supabase: SupabaseClient,
  table:
    | "cloudflare_connection_shares"
    | "cloudflare_zone_shares"
    | "link_domain_shares"
    | "short_link_shares",
  column: "connection_id" | "zone_id" | "domain_id" | "short_link_id",
  target: string,
  callerId: string,
): Promise<ShareRole | null> {
  const { data } = await supabase
    .from(table)
    .select("role")
    .eq(column, target)
    .eq("user_id", callerId)
    .maybeSingle();
  return parseShareRole(data?.role);
}

async function editorConnections(supabase: SupabaseClient, callerId: string): Promise<string[]> {
  const { data } = await supabase
    .from("cloudflare_connection_shares")
    .select("connection_id")
    .eq("user_id", callerId)
    .eq("role", "editor");
  return (data ?? []).map((row) => String(row.connection_id));
}

async function claimZone(
  supabase: SupabaseClient,
  ownerUserId: string,
  zone: CloudflareZone,
  connectionId: string | null,
): Promise<{ ownerUserId: string; connectionId: string | null }> {
  const apex = zone.name.toLowerCase();
  const { data: byId } = await supabase
    .from("cloudflare_zones")
    .select("owner_user_id, connection_id")
    .eq("zone_id", zone.id)
    .maybeSingle();
  if (byId?.owner_user_id)
    return {
      ownerUserId: String(byId.owner_user_id),
      connectionId: (byId.connection_id as string | null) ?? connectionId,
    };
  const { data: byApex } = await supabase
    .from("cloudflare_zones")
    .select("owner_user_id, connection_id")
    .eq("apex", apex)
    .maybeSingle();
  if (byApex?.owner_user_id)
    return {
      ownerUserId: String(byApex.owner_user_id),
      connectionId: (byApex.connection_id as string | null) ?? connectionId,
    };
  const { error } = await supabase.from("cloudflare_zones").insert({
    zone_id: zone.id,
    apex,
    owner_user_id: ownerUserId,
    connection_id: connectionId,
  });
  if (error?.code === "23505") {
    const { data: again } = await supabase
      .from("cloudflare_zones")
      .select("owner_user_id, connection_id")
      .eq("zone_id", zone.id)
      .maybeSingle();
    if (again?.owner_user_id)
      return {
        ownerUserId: String(again.owner_user_id),
        connectionId: (again.connection_id as string | null) ?? connectionId,
      };
  }
  return { ownerUserId, connectionId };
}

/** Claim every zone this user's Cloudflare token can see, without taking one already claimed. */
export async function claimVisibleZones(userId: string): Promise<void> {
  const connections = await connectionTokens(userId);
  const supabase = getServiceSupabase();
  for (const connection of connections) {
    const zones = await listCloudflareZones(connection.token);
    for (const zone of zones) await claimZone(supabase, userId, zone, connection.id);
  }
}

/**
 * The role this person has on a hostname.
 * A share of that exact domain wins over a zone share, which wins over the whole account.
 * editor can create links. manager can change the links that already exist.
 */
export async function domainRole(
  supabase: SupabaseClient,
  userId: string,
  domainId: string,
): Promise<ShareRole | null> {
  const { data } = await supabase
    .from("link_domains")
    .select("kind, hostname, owner_user_id")
    .eq("id", domainId)
    .maybeSingle();
  if (!data) return null;
  if (data.owner_user_id === userId) return "editor";
  const hostname = String(data.hostname);
  const direct = await shareOn(supabase, "link_domain_shares", "domain_id", domainId, userId);
  if (direct) return direct;
  // Platform domains are only reachable by the person who added them or a
  // direct share; Cloudflare zones never cover them.
  if (data.kind === "platform") return null;
  const covering = await zonesCovering(supabase, hostname);
  for (const zone of covering) {
    if (zone.owner_user_id === userId) return "editor";
    const zoneRole = await shareOn(
      supabase,
      "cloudflare_zone_shares",
      "zone_id",
      zone.zone_id,
      userId,
    );
    if (zoneRole) return zoneRole;
    if (zone.connection_id) {
      const accountRole = await shareOn(
        supabase,
        "cloudflare_connection_shares",
        "connection_id",
        zone.connection_id,
        userId,
      );
      if (accountRole) return accountRole;
    }
  }
  return null;
}

export async function domainWritable(
  supabase: SupabaseClient,
  userId: string,
  domainId: string,
): Promise<boolean> {
  return roleCanCreate(await domainRole(supabase, userId, domainId));
}

export async function domainManageable(
  supabase: SupabaseClient,
  userId: string,
  domainId: string,
): Promise<boolean> {
  return roleCanManage(await domainRole(supabase, userId, domainId));
}

/** Domains this person can see, with the most specific share role. */
export async function domainAccessMap(
  supabase: SupabaseClient,
  userId: string,
): Promise<Map<string, ShareRole>> {
  const map = new Map<string, ShareRole>();
  const owned = new Set<string>();
  // Every domain this person added, platform ones included.
  const { data: ownRows } = await supabase
    .from("link_domains")
    .select("id")
    .eq("owner_user_id", userId);
  for (const row of ownRows ?? []) {
    const id = String((row as { id: string }).id);
    owned.add(id);
    map.set(id, "editor");
  }
  const apply = (id: string, role: ShareRole) => {
    if (owned.has(id)) return;
    map.set(id, role);
  };
  const { data: connections } = await supabase
    .from("cloudflare_connection_shares")
    .select("connection_id, role")
    .eq("user_id", userId);
  const connectionRole = new Map(
    (connections ?? []).flatMap((row) => {
      const role = parseShareRole(row.role);
      return role ? [[String(row.connection_id), role] as const] : [];
    }),
  );
  if (connectionRole.size > 0) {
    const { data: zones } = await supabase
      .from("cloudflare_zones")
      .select("apex, connection_id")
      .in("connection_id", [...connectionRole.keys()]);
    const { data: domains } = await supabase
      .from("link_domains")
      .select("id, hostname")
      .eq("kind", "custom");
    for (const domain of domains ?? []) {
      const hostname = String(domain.hostname);
      // The most specific covering zone decides, not row order.
      let best: { apex: string; role: ShareRole } | null = null;
      for (const zone of zones ?? []) {
        const role = connectionRole.get(String(zone.connection_id));
        const apex = String(zone.apex);
        if (role && hostnameUnderApex(hostname, apex) && (!best || apex.length > best.apex.length))
          best = { apex, role };
      }
      if (best) apply(String(domain.id), best.role);
    }
  }
  const { data: zoneShares } = await supabase
    .from("cloudflare_zone_shares")
    .select("zone_id, role")
    .eq("user_id", userId);
  const zoneRole = new Map(
    (zoneShares ?? []).flatMap((row) => {
      const role = parseShareRole(row.role);
      return role ? [[String(row.zone_id), role] as const] : [];
    }),
  );
  if (zoneRole.size > 0) {
    const { data: zones } = await supabase
      .from("cloudflare_zones")
      .select("zone_id, apex")
      .in("zone_id", [...zoneRole.keys()]);
    const { data: domains } = await supabase
      .from("link_domains")
      .select("id, hostname")
      .eq("kind", "custom");
    for (const domain of domains ?? []) {
      const hostname = String(domain.hostname);
      let best: { apex: string; role: ShareRole } | null = null;
      for (const zone of zones ?? []) {
        const role = zoneRole.get(String(zone.zone_id));
        const apex = String(zone.apex);
        if (role && hostnameUnderApex(hostname, apex) && (!best || apex.length > best.apex.length))
          best = { apex, role };
      }
      if (best) apply(String(domain.id), best.role);
    }
  }
  const { data: direct } = await supabase
    .from("link_domain_shares")
    .select("domain_id, role")
    .eq("user_id", userId);
  for (const row of direct ?? []) {
    const role = parseShareRole(row.role);
    if (role) apply(String(row.domain_id), role);
  }
  return map;
}

async function canAddHostname(
  supabase: SupabaseClient,
  callerId: string,
  zone: ZoneRow,
): Promise<boolean> {
  if (zone.owner_user_id === callerId) return true;
  if (
    (await shareOn(supabase, "cloudflare_zone_shares", "zone_id", zone.zone_id, callerId)) ===
    "editor"
  )
    return true;
  if (!zone.connection_id) return false;
  return (
    (await shareOn(
      supabase,
      "cloudflare_connection_shares",
      "connection_id",
      zone.connection_id,
      callerId,
    )) === "editor"
  );
}

/** Connection whose token may write the forwarding rule for this hostname. */
export async function dnsConnectionFor(callerId: string, hostname: string): Promise<string | null> {
  const supabase = getServiceSupabase();
  const covering = await zonesCovering(supabase, hostname);
  for (const zone of covering) {
    if (zone.connection_id && (await canAddHostname(supabase, callerId, zone)))
      return zone.connection_id;
  }
  return null;
}

export async function addCustomDomain(input: { userId: string; hostname: string }): Promise<
  | {
      ok: true;
      domain: unknown;
      records: Array<{ type: string; name: string; value: string }>;
      dns: { published: boolean; error?: string; written: number } | null;
    }
  | { ok: false; error: string; status: number }
> {
  const hostname = cleanHostname(input.hostname);
  if (!hostname)
    return {
      ok: false,
      error: "Enter a domain or subdomain such as go.example.com",
      status: 400,
    };
  const supabase = getServiceSupabase();
  if (isLinkZoneHost(hostname)) return claimLinkZoneHost(supabase, input.userId, hostname);
  try {
    await claimVisibleZones(input.userId);
  } catch (err) {
    console.error("[cloudflare] claim zones", err);
  }
  const covering = await zonesCovering(supabase, hostname);
  for (const zone of covering) {
    if (!(await canAddHostname(supabase, input.userId, zone)))
      return { ok: false, error: DENY, status: 403 };
  }
  const domainOwnerId = covering.some((zone) => zone.owner_user_id === input.userId)
    ? input.userId
    : ([...covering].sort((a, b) => b.apex.length - a.apex.length)[0]?.owner_user_id ??
      input.userId);

  let dnsConnection = covering.find((zone) => zone.connection_id)?.connection_id ?? null;
  const own = await connectionTokens(input.userId);
  let foundZone = false;
  for (const connection of own) {
    const seen = await findCloudflareZone(connection.token, hostname);
    if (!seen.zone) continue;
    const claimed = await claimZone(supabase, input.userId, seen.zone, connection.id);
    const row: ZoneRow = {
      id: "",
      zone_id: seen.zone.id,
      apex: seen.zone.name,
      owner_user_id: claimed.ownerUserId,
      connection_id: claimed.connectionId,
    };
    if (!(await canAddHostname(supabase, input.userId, row)))
      return { ok: false, error: DENY, status: 403 };
    dnsConnection = claimed.connectionId;
    foundZone = true;
    break;
  }
  if (!foundZone) {
    for (const connectionId of await editorConnections(supabase, input.userId)) {
      const token = await cloudflareTokenForConnection(connectionId);
      if (!token) continue;
      const found = await findCloudflareZone(token, hostname);
      if (!found.zone) continue;
      const { data: ownerRow } = await supabase
        .from("cloudflare_connections")
        .select("user_id")
        .eq("id", connectionId)
        .maybeSingle();
      const ownerId = String(ownerRow?.user_id ?? input.userId);
      const claimed = await claimZone(supabase, ownerId, found.zone, connectionId);
      const row: ZoneRow = {
        id: "",
        zone_id: found.zone.id,
        apex: found.zone.name,
        owner_user_id: claimed.ownerUserId,
        connection_id: claimed.connectionId,
      };
      if (!(await canAddHostname(supabase, input.userId, row)))
        return { ok: false, error: DENY, status: 403 };
      dnsConnection = claimed.connectionId;
      break;
    }
  }

  // Forwarding through the user's Cloudflare when it holds the zone; otherwise
  // the redirect is shown for them to set up wherever the domain's DNS lives.
  const records = forwardInstructions(hostname);
  const { data, error } = await supabase
    .from("link_domains")
    .insert({
      hostname,
      kind: "custom",
      status: "pending",
      group_key: hostname,
      owner_user_id: domainOwnerId,
      verification: records,
    })
    .select("id, hostname, kind, status, group_key, verification")
    .single();
  if (error) {
    if (error.code === "23505")
      return { ok: false, error: "That domain is already added", status: 409 };
    return { ok: false, error: error.message, status: 500 };
  }
  let dns: { published: boolean; error?: string; written: number } | null = null;
  try {
    dns = dnsConnection ? await forwardLinkDomainForConnection(dnsConnection, hostname) : null;
  } catch (err) {
    console.error("[cloudflare] forward domain", err);
    dns = {
      published: false,
      error: "Could not set up forwarding in Cloudflare",
      written: 0,
    };
  }
  // The rule works as soon as Cloudflare saves it, so the domain is live now.
  if (dns?.published) {
    await supabase
      .from("link_domains")
      .update({ status: "active", updated_at: new Date().toISOString() })
      .eq("id", data.id);
    rememberCustomHost(hostname, hostname);
    return { ok: true, domain: { ...data, status: "active" }, records: [], dns };
  }
  // SaaS mode (when configured): the owner adds one CNAME instead of a redirect.
  const saas = await attachSaasHostname(hostname).catch(() => null);
  if (saas && "records" in saas) {
    await supabase
      .from("link_domains")
      .update({
        status: saas.active ? "active" : "pending",
        verification: saas.records,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id);
    if (saas.active) rememberCustomHost(hostname, hostname);
    return {
      ok: true,
      domain: { ...data, status: saas.active ? "active" : "pending", verification: saas.records },
      records: saas.records,
      dns,
    };
  }
  return { ok: true, domain: data, records, dns };
}

/** A free name.fredirect.com: live at once, served by the wildcard. */
async function claimLinkZoneHost(
  supabase: SupabaseClient,
  userId: string,
  hostname: string,
): Promise<
  | { ok: true; domain: unknown; records: []; dns: null }
  | { ok: false; error: string; status: number }
> {
  let problem = linkZoneHostProblem(hostname);
  if (problem && !linkZoneHostProblem(hostname, { allowReserved: true })) {
    // A reserved name: only the install's admins may take it.
    const { data: who } = await supabase
      .from("users")
      .select("email")
      .eq("id", userId)
      .maybeSingle();
    if (isAppAdmin(who as { email?: string | null } | null)) problem = null;
  }
  if (problem) return { ok: false, error: problem, status: 400 };
  const { data, error } = await supabase
    .from("link_domains")
    .insert({
      hostname,
      kind: "custom",
      status: "active",
      group_key: hostname,
      owner_user_id: userId,
      verification: [],
    })
    .select("id, hostname, kind, status, group_key, verification")
    .single();
  if (error) {
    if (error.code === "23505")
      return { ok: false, error: `${hostname} is taken. Pick another name.`, status: 409 };
    return { ok: false, error: error.message, status: 500 };
  }
  rememberCustomHost(hostname, hostname);
  return { ok: true, domain: data, records: [], dns: null };
}

/** Re-checks a forwarded domain: live once it redirects to fRedirect. */
export async function checkDomainForwarding(
  hostname: string,
): Promise<{ verified: boolean; records: Array<{ type: string; name: string; value: string }> }> {
  if (isLinkZoneHost(hostname)) return { verified: true, records: [] };
  const saas = await saasHostnameState(hostname);
  if (saas) {
    const verified = saas.active || (await domainForwards(hostname));
    return { verified, records: verified ? [] : saas.records };
  }
  const verified = await domainForwards(hostname);
  return { verified, records: verified ? [] : forwardInstructions(hostname) };
}

/** Owner removes a hostname. Links on it go with it, and so does the forwarding rule this app wrote. */
export async function removeCustomDomain(input: {
  userId: string;
  domainId: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const supabase = getServiceSupabase();
  const { data } = await supabase
    .from("link_domains")
    .select("id, hostname, kind, owner_user_id")
    .eq("id", input.domainId)
    .maybeSingle();
  if (!data || data.kind !== "custom" || data.owner_user_id !== input.userId)
    return { ok: false, error: "Domain not found", status: 404 };
  const hostname = String(data.hostname);
  const { error: linkError } = await supabase
    .from("short_links")
    .delete()
    .eq("domain_id", input.domainId);
  if (linkError) return { ok: false, error: linkError.message, status: 500 };
  const { error } = await supabase.from("link_domains").delete().eq("id", input.domainId);
  if (error) return { ok: false, error: error.message, status: 500 };
  rememberCustomHost(hostname, null);
  if (!isLinkZoneHost(hostname)) {
    const connectionId = await dnsConnectionFor(input.userId, hostname).catch(() => null);
    if (connectionId) await unforwardLinkDomainForConnection(connectionId, hostname);
    await detachSaasHostname(hostname);
  }
  return { ok: true };
}

function inviteUrl(kind: "domain" | "cloudflare" | "zone" | "link", token: string): string {
  return `${SITE_ORIGIN}/invite/${kind}/${token}`;
}

export async function mintDomainInvite(
  userId: string,
  domainId: string,
  role: ShareRole = "manager",
): Promise<{ ok: true; url: string } | { ok: false; error: string; status: number }> {
  const supabase = getServiceSupabase();
  const { data: domain } = await supabase
    .from("link_domains")
    .select("id, kind, owner_user_id")
    .eq("id", domainId)
    .maybeSingle();
  if (!domain || domain.kind !== "custom")
    return { ok: false, error: "Domain not found", status: 404 };
  if (domain.owner_user_id !== userId)
    return {
      ok: false,
      error: "Only the domain owner can invite",
      status: 403,
    };
  const token = generateInviteToken();
  const { error } = await supabase.from("link_domain_invites").insert({
    domain_id: domainId,
    role,
    token,
    created_by: userId,
  });
  if (error) return { ok: false, error: error.message, status: 500 };
  return { ok: true, url: inviteUrl("domain", token) };
}

async function canInviteLink(
  supabase: SupabaseClient,
  userId: string,
  linkId: string,
): Promise<{ ok: true; linkId: string } | { ok: false; error: string; status: number }> {
  const { data: link } = await supabase
    .from("short_links")
    .select("id, owner_user_id, domain_id")
    .eq("id", linkId)
    .maybeSingle();
  if (!link) return { ok: false, error: "Link not found", status: 404 };
  if (String(link.owner_user_id) === userId) return { ok: true, linkId: String(link.id) };
  const { data: domain } = await supabase
    .from("link_domains")
    .select("owner_user_id")
    .eq("id", link.domain_id)
    .maybeSingle();
  if (domain?.owner_user_id === userId) return { ok: true, linkId: String(link.id) };
  return {
    ok: false,
    error: "Only the link owner or the domain owner can invite",
    status: 403,
  };
}

export async function linkSharedWith(
  supabase: SupabaseClient,
  userId: string,
  linkId: string,
): Promise<boolean> {
  return roleCanManage(
    await shareOn(supabase, "short_link_shares", "short_link_id", linkId, userId),
  );
}

export async function mintLinkInvite(
  userId: string,
  linkId: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string; status: number }> {
  const supabase = getServiceSupabase();
  const allowed = await canInviteLink(supabase, userId, linkId);
  if (!allowed.ok) return allowed;
  const token = generateInviteToken();
  const { error } = await supabase.from("short_link_invites").insert({
    short_link_id: linkId,
    role: "manager",
    token,
    created_by: userId,
  });
  if (error) return { ok: false, error: error.message, status: 500 };
  return { ok: true, url: inviteUrl("link", token) };
}

export async function acceptLinkInvite(userId: string, token: string) {
  const supabase = getServiceSupabase();
  const invite = await liveInvite(supabase, "short_link_invites", token);
  if (!invite.ok) return invite;
  const linkId = String(invite.row.short_link_id);
  const { error } = await supabase.from("short_link_shares").upsert(
    {
      short_link_id: linkId,
      user_id: userId,
      role: "manager",
      added_by: (invite.row.created_by as string | null) ?? null,
    },
    { onConflict: "short_link_id,user_id" },
  );
  if (error) return { ok: false as const, error: error.message, status: 500 };
  await supabase
    .from("short_link_invites")
    .update({ used_by: userId, used_at: new Date().toISOString() })
    .eq("id", invite.row.id);
  return { ok: true as const };
}

const INVITE_TABLE = {
  cloudflare: "cloudflare_connection_invites",
  zone: "cloudflare_zone_invites",
  domain: "link_domain_invites",
  link: "short_link_invites",
} as const;

export async function revokeShareInvite(
  actorId: string,
  kind: keyof typeof INVITE_TABLE,
  inviteId: string,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const supabase = getServiceSupabase();
  const table = INVITE_TABLE[kind];
  const { data } = await supabase.from(table).select("*").eq("id", inviteId).maybeSingle();
  if (!data) return { ok: false, error: "Invite not found", status: 404 };
  const row = data as Record<string, unknown>;
  if (kind === "cloudflare") {
    const connectionId = typeof row.connection_id === "string" ? row.connection_id : "";
    if (!connectionId || !(await ownsConnection(supabase, actorId, connectionId)))
      return { ok: false, error: "Invite not found", status: 404 };
  } else if (kind === "zone") {
    if (row.owner_user_id !== actorId) return { ok: false, error: "Invite not found", status: 404 };
  } else if (kind === "domain") {
    const { data: domain } = await supabase
      .from("link_domains")
      .select("owner_user_id")
      .eq("id", String(row.domain_id ?? ""))
      .maybeSingle();
    if (!domain || domain.owner_user_id !== actorId)
      return { ok: false, error: "Invite not found", status: 404 };
  } else {
    const allowed = await canInviteLink(supabase, actorId, String(row.short_link_id ?? ""));
    if (!allowed.ok) return { ok: false, error: "Invite not found", status: 404 };
  }
  if (row.revoked_at) return { ok: true };
  const { error } = await supabase
    .from(table)
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", inviteId);
  if (error) return { ok: false, error: error.message, status: 500 };
  return { ok: true };
}

export async function setLinkShare(
  actorId: string,
  linkId: string,
  memberId: string,
  role: ShareRole | null,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const supabase = getServiceSupabase();
  const allowed = await canInviteLink(supabase, actorId, linkId);
  if (!allowed.ok) return allowed;
  if (!role) {
    await supabase
      .from("short_link_shares")
      .delete()
      .eq("short_link_id", linkId)
      .eq("user_id", memberId);
    return { ok: true };
  }
  const { error } = await supabase.from("short_link_shares").upsert(
    {
      short_link_id: linkId,
      user_id: memberId,
      role: "manager",
      added_by: actorId,
    },
    { onConflict: "short_link_id,user_id" },
  );
  if (error) return { ok: false, error: error.message, status: 500 };
  return { ok: true };
}

export async function setDomainShare(
  actorId: string,
  domainId: string,
  memberId: string,
  role: ShareRole | null,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const supabase = getServiceSupabase();
  const { data: domain } = await supabase
    .from("link_domains")
    .select("id, kind, owner_user_id")
    .eq("id", domainId)
    .maybeSingle();
  if (!domain || domain.kind !== "custom" || domain.owner_user_id !== actorId)
    return { ok: false, error: "Domain not found", status: 404 };
  if (!role) {
    await supabase
      .from("link_domain_shares")
      .delete()
      .eq("domain_id", domainId)
      .eq("user_id", memberId);
    return { ok: true };
  }
  const { error } = await supabase.from("link_domain_shares").upsert(
    {
      domain_id: domainId,
      user_id: memberId,
      role,
      added_by: actorId,
    },
    { onConflict: "domain_id,user_id" },
  );
  if (error) return { ok: false, error: error.message, status: 500 };
  return { ok: true };
}

export async function mintCloudflareInvite(
  userId: string,
  connectionId: string,
  role: ShareRole = "manager",
): Promise<{ ok: true; url: string } | { ok: false; error: string; status: number }> {
  const supabase = getServiceSupabase();
  const { data: connection } = await supabase
    .from("cloudflare_connections")
    .select("id, user_id")
    .eq("id", connectionId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!connection)
    return {
      ok: false,
      error: "Connect Cloudflare before sharing it",
      status: 409,
    };
  const token = generateInviteToken();
  const { error } = await supabase.from("cloudflare_connection_invites").insert({
    owner_user_id: userId,
    connection_id: connectionId,
    role,
    token,
    created_by: userId,
  });
  if (error) return { ok: false, error: error.message, status: 500 };
  return { ok: true, url: inviteUrl("cloudflare", token) };
}

export async function mintZoneInvite(
  userId: string,
  zoneId: string,
  role: ShareRole = "manager",
): Promise<{ ok: true; url: string } | { ok: false; error: string; status: number }> {
  const supabase = getServiceSupabase();
  const { data: zone } = await supabase
    .from("cloudflare_zones")
    .select("zone_id, owner_user_id")
    .eq("zone_id", zoneId)
    .maybeSingle();
  if (!zone || zone.owner_user_id !== userId)
    return { ok: false, error: "Domain not found", status: 404 };
  const token = generateInviteToken();
  const { error } = await supabase.from("cloudflare_zone_invites").insert({
    zone_id: zoneId,
    owner_user_id: userId,
    role,
    token,
    created_by: userId,
  });
  if (error) return { ok: false, error: error.message, status: 500 };
  return { ok: true, url: inviteUrl("zone", token) };
}

async function liveInvite(
  supabase: SupabaseClient,
  table:
    | "link_domain_invites"
    | "cloudflare_connection_invites"
    | "cloudflare_zone_invites"
    | "short_link_invites",
  token: string,
): Promise<
  { ok: true; row: Record<string, unknown> } | { ok: false; error: string; status: number }
> {
  const { data } = await supabase.from(table).select("*").eq("token", token).maybeSingle();
  if (!data) return { ok: false, error: "Invite not found", status: 404 };
  const row = data as Record<string, unknown>;
  if (row.revoked_at) return { ok: false, error: "Invite has been revoked", status: 410 };
  if (row.used_at) return { ok: false, error: "Invite has already been used", status: 410 };
  if (typeof row.expires_at === "string" && Date.parse(row.expires_at) < Date.now())
    return { ok: false, error: "Invite has expired", status: 410 };
  return { ok: true, row };
}

export async function acceptDomainInvite(
  userId: string,
  token: string,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const supabase = getServiceSupabase();
  const invite = await liveInvite(supabase, "link_domain_invites", token);
  if (!invite.ok) return invite;
  const domainId = String(invite.row.domain_id);
  const role = parseShareRole(invite.row.role) ?? "manager";
  const { error } = await supabase.from("link_domain_shares").upsert(
    {
      domain_id: domainId,
      user_id: userId,
      role,
      added_by: (invite.row.created_by as string | null) ?? userId,
    },
    { onConflict: "domain_id,user_id" },
  );
  if (error) return { ok: false, error: error.message, status: 500 };
  await supabase
    .from("link_domain_invites")
    .update({ used_at: new Date().toISOString(), used_by: userId })
    .eq("id", invite.row.id);
  return { ok: true };
}

export async function acceptCloudflareInvite(
  userId: string,
  token: string,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const supabase = getServiceSupabase();
  const invite = await liveInvite(supabase, "cloudflare_connection_invites", token);
  if (!invite.ok) return invite;
  const ownerId = String(invite.row.owner_user_id);
  let connectionId = typeof invite.row.connection_id === "string" ? invite.row.connection_id : null;
  if (!connectionId) {
    const { data: connection } = await supabase
      .from("cloudflare_connections")
      .select("id")
      .eq("user_id", ownerId)
      .limit(1)
      .maybeSingle();
    connectionId = connection?.id ? String(connection.id) : null;
  }
  if (ownerId !== userId && connectionId) {
    const role = parseShareRole(invite.row.role) ?? "manager";
    const { error } = await supabase.from("cloudflare_connection_shares").upsert(
      {
        owner_user_id: ownerId,
        connection_id: connectionId,
        user_id: userId,
        role,
        added_by: (invite.row.created_by as string | null) ?? ownerId,
      },
      { onConflict: "connection_id,user_id" },
    );
    if (error) return { ok: false, error: error.message, status: 500 };
  }
  await supabase
    .from("cloudflare_connection_invites")
    .update({ used_at: new Date().toISOString(), used_by: userId })
    .eq("id", invite.row.id);
  return { ok: true };
}

export async function acceptZoneInvite(
  userId: string,
  token: string,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const supabase = getServiceSupabase();
  const invite = await liveInvite(supabase, "cloudflare_zone_invites", token);
  if (!invite.ok) return invite;
  const zoneId = String(invite.row.zone_id);
  const role = parseShareRole(invite.row.role) ?? "manager";
  if (String(invite.row.owner_user_id) !== userId) {
    const { error } = await supabase.from("cloudflare_zone_shares").upsert(
      {
        zone_id: zoneId,
        user_id: userId,
        role,
        added_by: (invite.row.created_by as string | null) ?? userId,
      },
      { onConflict: "zone_id,user_id" },
    );
    if (error) return { ok: false, error: error.message, status: 500 };
  }
  await supabase
    .from("cloudflare_zone_invites")
    .update({ used_at: new Date().toISOString(), used_by: userId })
    .eq("id", invite.row.id);
  return { ok: true };
}

async function emailsFor(supabase: SupabaseClient, ids: string[]) {
  const emails = new Map<string, string | null>();
  const names = new Map<string, string | null>();
  const unique = [...new Set(ids)];
  if (unique.length === 0) return { emails, names };
  const { data } = await supabase.from("users").select("id, email, name").in("id", unique);
  for (const row of data ?? []) {
    emails.set(String(row.id), (row.email as string | null) ?? null);
    const name = row.name;
    names.set(String(row.id), typeof name === "string" && name.trim() ? name.trim() : null);
  }
  return { emails, names };
}

export async function accessPanel(userId: string) {
  const supabase = getServiceSupabase();
  const { data: accounts } = await supabase
    .from("cloudflare_connections")
    .select("id, account_name")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  const connectionIds = (accounts ?? []).map((row) => String(row.id));
  const { data: zones } = connectionIds.length
    ? await supabase
        .from("cloudflare_zones")
        .select("id, zone_id, apex, connection_id")
        .in("connection_id", connectionIds)
        .order("apex", { ascending: true })
    : { data: [] };
  const zoneIds = (zones ?? []).map((row) => String(row.zone_id));
  const [{ data: accountShares }, { data: zoneShares }] = await Promise.all([
    connectionIds.length
      ? supabase
          .from("cloudflare_connection_shares")
          .select("connection_id, user_id, role")
          .in("connection_id", connectionIds)
      : Promise.resolve({ data: [] }),
    zoneIds.length
      ? supabase
          .from("cloudflare_zone_shares")
          .select("zone_id, user_id, role")
          .in("zone_id", zoneIds)
      : Promise.resolve({ data: [] }),
  ]);
  const { data: ownedHosts } = await supabase
    .from("link_domains")
    .select("id")
    .eq("kind", "custom")
    .eq("owner_user_id", userId);
  const hostIds = (ownedHosts ?? []).map((row) => String(row.id));
  const { data: domainShareRows } = hostIds.length
    ? await supabase
        .from("link_domain_shares")
        .select("domain_id, user_id, role")
        .in("domain_id", hostIds)
    : { data: [] };
  const { data: incomingZoneShares } = await supabase
    .from("cloudflare_zone_shares")
    .select("zone_id, role")
    .eq("user_id", userId);
  const ownedZoneIds = new Set(zoneIds);
  const incoming = (incomingZoneShares ?? []).flatMap((row) => {
    const zoneId = String(row.zone_id);
    const role = parseShareRole(row.role);
    if (!role || ownedZoneIds.has(zoneId)) return [];
    return [{ zoneId, role }];
  });
  const { data: incomingZones } = incoming.length
    ? await supabase
        .from("cloudflare_zones")
        .select("zone_id, apex")
        .in(
          "zone_id",
          incoming.map((row) => row.zoneId),
        )
    : { data: [] };
  const incomingRole = new Map(incoming.map((row) => [row.zoneId, row.role]));
  const shareableLinkIds = new Set<string>();
  const { data: ownedLinks } = await supabase
    .from("short_links")
    .select("id")
    .eq("owner_user_id", userId);
  for (const row of ownedLinks ?? []) shareableLinkIds.add(String(row.id));
  if (hostIds.length > 0) {
    const { data: domainLinks } = await supabase
      .from("short_links")
      .select("id")
      .in("domain_id", hostIds);
    for (const row of domainLinks ?? []) shareableLinkIds.add(String(row.id));
  }
  const linkIdList = [...shareableLinkIds];
  const { data: linkShareRows } = linkIdList.length
    ? await supabase
        .from("short_link_shares")
        .select("short_link_id, user_id, role")
        .in("short_link_id", linkIdList)
    : { data: [] };
  const [
    { data: accountInvites },
    { data: zoneInvites },
    { data: domainInvites },
    { data: linkInvites },
  ] = await Promise.all([
    supabase
      .from("cloudflare_connection_invites")
      .select("id, connection_id, role, created_at")
      .eq("owner_user_id", userId)
      .is("used_at", null)
      .is("revoked_at", null),
    zoneIds.length
      ? supabase
          .from("cloudflare_zone_invites")
          .select("id, zone_id, role, created_at")
          .eq("owner_user_id", userId)
          .in("zone_id", zoneIds)
          .is("used_at", null)
          .is("revoked_at", null)
      : Promise.resolve({ data: [] }),
    hostIds.length
      ? supabase
          .from("link_domain_invites")
          .select("id, domain_id, role, created_at")
          .in("domain_id", hostIds)
          .is("used_at", null)
          .is("revoked_at", null)
      : Promise.resolve({ data: [] }),
    linkIdList.length
      ? supabase
          .from("short_link_invites")
          .select("id, short_link_id, role, created_at")
          .in("short_link_id", linkIdList)
          .is("used_at", null)
          .is("revoked_at", null)
      : Promise.resolve({ data: [] }),
  ]);
  const pendingFor = (
    rows: Array<Record<string, unknown>> | null,
    column: string,
    target: string,
  ) =>
    (rows ?? []).flatMap((row) => {
      if (String(row[column] ?? "") !== target) return [];
      const role = parseShareRole(row.role);
      if (!role) return [];
      return [
        {
          id: String(row.id),
          role,
          createdAt: String(row.created_at ?? ""),
        },
      ];
    });
  const { emails, names } = await emailsFor(supabase, [
    ...(accountShares ?? []).map((row) => String(row.user_id)),
    ...(zoneShares ?? []).map((row) => String(row.user_id)),
    ...(domainShareRows ?? []).map((row) => String(row.user_id)),
    ...(linkShareRows ?? []).map((row) => String(row.user_id)),
  ]);
  const asMember = (userId: string, roleRaw: string) => {
    const role = parseShareRole(roleRaw);
    if (!role) return null;
    return {
      userId,
      email: emails.get(userId) ?? null,
      name: names.get(userId) ?? null,
      role,
    };
  };
  return {
    sharedZones: (incomingZones ?? [])
      .map((zone) => {
        const zoneId = String(zone.zone_id);
        const role = incomingRole.get(zoneId);
        if (!role) return null;
        return { zoneId, apex: String(zone.apex), role };
      })
      .filter((zone) => zone != null)
      .sort((a, b) => a.apex.localeCompare(b.apex)),
    linkShares: linkIdList.flatMap((linkId) => {
      const shares = (linkShareRows ?? []).flatMap((row) => {
        if (String(row.short_link_id) !== linkId) return [];
        const member = asMember(String(row.user_id), String(row.role));
        return member ? [member] : [];
      });
      return shares.length > 0 ? [{ linkId, shares }] : [];
    }),
    pendingLinkInvites: linkIdList.flatMap((linkId) => {
      const invites = pendingFor(
        (linkInvites ?? []) as Array<Record<string, unknown>>,
        "short_link_id",
        linkId,
      );
      return invites.length > 0 ? [{ linkId, invites }] : [];
    }),
    domainShares: hostIds.map((domainId) => ({
      domainId,
      shares: (domainShareRows ?? []).flatMap((row) => {
        if (String(row.domain_id) !== domainId) return [];
        const member = asMember(String(row.user_id), String(row.role));
        return member ? [member] : [];
      }),
      pendingInvites: pendingFor(
        (domainInvites ?? []) as Array<Record<string, unknown>>,
        "domain_id",
        domainId,
      ),
    })),
    accounts: (accounts ?? []).map((account) => ({
      id: String(account.id),
      accountName: (account.account_name as string | null) ?? null,
      shares: (accountShares ?? []).flatMap((row) => {
        if (String(row.connection_id) !== String(account.id)) return [];
        const member = asMember(String(row.user_id), String(row.role));
        return member ? [member] : [];
      }),
      pendingInvites: pendingFor(
        (accountInvites ?? []) as Array<Record<string, unknown>>,
        "connection_id",
        String(account.id),
      ),
      zones: (zones ?? [])
        .filter((zone) => String(zone.connection_id) === String(account.id))
        .map((zone) => ({
          id: String(zone.id),
          zoneId: String(zone.zone_id),
          apex: String(zone.apex),
          shares: (zoneShares ?? []).flatMap((row) => {
            if (String(row.zone_id) !== String(zone.zone_id)) return [];
            const member = asMember(String(row.user_id), String(row.role));
            return member ? [member] : [];
          }),
          pendingInvites: pendingFor(
            (zoneInvites ?? []) as Array<Record<string, unknown>>,
            "zone_id",
            String(zone.zone_id),
          ),
        })),
    })),
  };
}

async function ownsConnection(
  supabase: SupabaseClient,
  userId: string,
  connectionId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from("cloudflare_connections")
    .select("id")
    .eq("id", connectionId)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

export async function setConnectionShare(
  actorId: string,
  connectionId: string,
  memberId: string,
  role: ShareRole | null,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const supabase = getServiceSupabase();
  if (!(await ownsConnection(supabase, actorId, connectionId)))
    return { ok: false, error: "Cloudflare account not found", status: 404 };
  if (!role) {
    await supabase
      .from("cloudflare_connection_shares")
      .delete()
      .eq("connection_id", connectionId)
      .eq("user_id", memberId);
    return { ok: true };
  }
  const { error } = await supabase.from("cloudflare_connection_shares").upsert(
    {
      connection_id: connectionId,
      owner_user_id: actorId,
      user_id: memberId,
      role,
      added_by: actorId,
    },
    { onConflict: "connection_id,user_id" },
  );
  if (error) return { ok: false, error: error.message, status: 500 };
  return { ok: true };
}

export async function setZoneShare(
  actorId: string,
  zoneId: string,
  memberId: string,
  role: ShareRole | null,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const supabase = getServiceSupabase();
  const { data: zone } = await supabase
    .from("cloudflare_zones")
    .select("owner_user_id")
    .eq("zone_id", zoneId)
    .maybeSingle();
  if (!zone || zone.owner_user_id !== actorId)
    return { ok: false, error: "Domain not found", status: 404 };
  if (!role) {
    await supabase
      .from("cloudflare_zone_shares")
      .delete()
      .eq("zone_id", zoneId)
      .eq("user_id", memberId);
    return { ok: true };
  }
  const { error } = await supabase.from("cloudflare_zone_shares").upsert(
    {
      zone_id: zoneId,
      user_id: memberId,
      role,
      added_by: actorId,
    },
    { onConflict: "zone_id,user_id" },
  );
  if (error) return { ok: false, error: error.message, status: 500 };
  return { ok: true };
}
