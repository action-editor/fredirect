import { createHash } from "node:crypto";
import { type CloudflareZone, cloudflareAccountName, listCloudflareZones } from "./dns";
import {
  decryptCloudflareSecret,
  encryptCloudflareSecret,
  refreshCloudflareToken,
  revokeCloudflareToken,
} from "./oauth";
import { type ForwardResult, forwardDomain, unforwardDomain } from "./forward";
import { getServiceSupabase } from "@/lib/supabase/service";

type TokenBundle = {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string | null;
  scope: string | null;
};

type ConnectionRow = {
  id: string;
  user_id: string;
  cloudflare_account_id: string;
  access_token: string;
  refresh_token: string | null;
  expires_at: string | null;
  account_name: string | null;
};

export type CloudflareAccount = {
  id: string;
  accountName: string | null;
  cloudflareAccountId: string;
};

function grantKey(token: TokenBundle): string {
  const seed = token.refreshToken || token.accessToken;
  return `grant-${createHash("sha256").update(seed).digest("hex").slice(0, 16)}`;
}

export async function listCloudflareAccounts(userId: string): Promise<CloudflareAccount[]> {
  const supabase = getServiceSupabase();
  const { data } = await supabase
    .from("cloudflare_connections")
    .select("id, account_name, cloudflare_account_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  return (data ?? []).map((row) => ({
    id: String(row.id),
    accountName: (row.account_name as string | null) ?? null,
    cloudflareAccountId: String(row.cloudflare_account_id),
  }));
}

export async function cloudflareStatus(userId: string): Promise<{
  connected: boolean;
  accountName: string | null;
  accounts: CloudflareAccount[];
}> {
  const accounts = await listCloudflareAccounts(userId);
  return {
    connected: accounts.length > 0,
    accountName: accounts[0]?.accountName ?? null,
    accounts,
  };
}

async function readConnection(id: string): Promise<ConnectionRow | null> {
  const supabase = getServiceSupabase();
  const { data } = await supabase
    .from("cloudflare_connections")
    .select(
      "id, user_id, cloudflare_account_id, access_token, refresh_token, expires_at, account_name",
    )
    .eq("id", id)
    .maybeSingle();
  return (data as ConnectionRow | null) ?? null;
}

async function upsertConnection(
  userId: string,
  accountId: string,
  accountName: string | null,
  token: TokenBundle,
): Promise<string> {
  const supabase = getServiceSupabase();
  const payload = {
    user_id: userId,
    cloudflare_account_id: accountId,
    access_token: encryptCloudflareSecret(token.accessToken),
    refresh_token: token.refreshToken ? encryptCloudflareSecret(token.refreshToken) : null,
    expires_at: token.expiresAt,
    scope: token.scope,
    account_name: accountName,
    updated_at: new Date().toISOString(),
  };
  const { data: existing } = await supabase
    .from("cloudflare_connections")
    .select("id")
    .eq("user_id", userId)
    .eq("cloudflare_account_id", accountId)
    .maybeSingle();
  if (existing?.id) {
    const { error } = await supabase
      .from("cloudflare_connections")
      .update(payload)
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
    return String(existing.id);
  }
  const { data, error } = await supabase
    .from("cloudflare_connections")
    .insert(payload)
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message || "Could not save Cloudflare");
  return String(data.id);
}

async function rememberZone(
  ownerUserId: string,
  connectionId: string,
  zone: CloudflareZone,
): Promise<void> {
  const supabase = getServiceSupabase();
  const apex = zone.name.toLowerCase();
  const { data: existing } = await supabase
    .from("cloudflare_zones")
    .select("id, owner_user_id, connection_id")
    .eq("zone_id", zone.id)
    .maybeSingle();
  if (existing) {
    if (String(existing.owner_user_id) === ownerUserId && !existing.connection_id) {
      await supabase
        .from("cloudflare_zones")
        .update({ connection_id: connectionId })
        .eq("id", existing.id);
    }
    return;
  }
  await supabase.from("cloudflare_zones").insert({
    zone_id: zone.id,
    apex,
    owner_user_id: ownerUserId,
    connection_id: connectionId,
  });
}

/** Save every Cloudflare account this OAuth grant can see. A second login adds another account. */
export async function saveCloudflareConnection(
  userId: string,
  token: TokenBundle,
  accountName: string | null,
): Promise<void> {
  const zones = await listCloudflareZones(token.accessToken);
  const groups = new Map<string, { name: string | null; zones: CloudflareZone[] }>();
  for (const zone of zones) {
    const accountId = zone.accountId || grantKey(token);
    const group = groups.get(accountId) ?? {
      name: zone.accountName ?? accountName,
      zones: [],
    };
    group.zones.push(zone);
    groups.set(accountId, group);
  }
  if (groups.size === 0) {
    await upsertConnection(userId, grantKey(token), accountName, token);
    return;
  }
  for (const [accountId, group] of groups) {
    const connectionId = await upsertConnection(userId, accountId, group.name, token);
    for (const zone of group.zones) await rememberZone(userId, connectionId, zone);
  }
}

export async function disconnectCloudflare(userId: string, connectionId: string): Promise<void> {
  const row = await readConnection(connectionId);
  if (!row || row.user_id !== userId) return;
  const supabase = getServiceSupabase();
  const { data: siblings } = await supabase
    .from("cloudflare_connections")
    .select("refresh_token")
    .eq("user_id", userId)
    .neq("id", connectionId);
  const sharesToken = (siblings ?? []).some(
    (sibling) => sibling.refresh_token && sibling.refresh_token === row.refresh_token,
  );
  if (!sharesToken && row.refresh_token) {
    try {
      await revokeCloudflareToken(decryptCloudflareSecret(row.refresh_token));
    } catch {
      // The local row still goes away.
    }
  } else if (!sharesToken && row.access_token) {
    try {
      await revokeCloudflareToken(decryptCloudflareSecret(row.access_token));
    } catch {
      // The local row still goes away.
    }
  }
  await supabase.from("cloudflare_connections").delete().eq("id", connectionId);
}

async function tokenForRow(row: ConnectionRow): Promise<string | null> {
  const expires = row.expires_at ? Date.parse(row.expires_at) : Number.NaN;
  const stale = Number.isFinite(expires) && expires < Date.now() + 60_000;
  if (!stale) return decryptCloudflareSecret(row.access_token);
  if (!row.refresh_token) return decryptCloudflareSecret(row.access_token);
  const refreshed = await refreshCloudflareToken(decryptCloudflareSecret(row.refresh_token));
  if (!refreshed.ok) return decryptCloudflareSecret(row.access_token);
  const accountName =
    (await cloudflareAccountName(refreshed.token.accessToken)) ?? row.account_name;
  await upsertConnection(row.user_id, row.cloudflare_account_id, accountName, refreshed.token);
  return refreshed.token.accessToken;
}

export async function connectionTokens(
  userId: string,
): Promise<Array<{ id: string; token: string }>> {
  const supabase = getServiceSupabase();
  const { data } = await supabase
    .from("cloudflare_connections")
    .select(
      "id, user_id, cloudflare_account_id, access_token, refresh_token, expires_at, account_name",
    )
    .eq("user_id", userId);
  const out: Array<{ id: string; token: string }> = [];
  for (const row of (data ?? []) as ConnectionRow[]) {
    const token = await tokenForRow(row);
    if (token) out.push({ id: row.id, token });
  }
  return out;
}

export async function cloudflareTokenForConnection(connectionId: string): Promise<string | null> {
  const row = await readConnection(connectionId);
  if (!row) return null;
  return tokenForRow(row);
}

/** Decrypted token for this user's first Cloudflare connection, refreshed when it is due. */
export async function cloudflareAccessToken(userId: string): Promise<string | null> {
  const tokens = await connectionTokens(userId);
  return tokens[0]?.token ?? null;
}

/** Forwards a hostname to fRedirect through this connection's zone. Null without a usable token. */
export async function forwardLinkDomainForConnection(
  connectionId: string,
  hostname: string,
): Promise<ForwardResult | null> {
  const token = await cloudflareTokenForConnection(connectionId);
  if (!token) return null;
  return forwardDomain(token, hostname);
}

/** Removes the forwarding rule this app wrote for a hostname. */
export async function unforwardLinkDomainForConnection(
  connectionId: string,
  hostname: string,
): Promise<void> {
  const token = await cloudflareTokenForConnection(connectionId);
  if (token) await unforwardDomain(token, hostname).catch(() => null);
}

export async function labelForNewConnection(accessToken: string): Promise<string | null> {
  return cloudflareAccountName(accessToken);
}
