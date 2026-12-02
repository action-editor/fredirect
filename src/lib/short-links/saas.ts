import type { DnsRecord } from "@/lib/short-links/link-hosting";

/**
 * Optional Cloudflare for SaaS mode: a customer points their own domain at
 * your zone with one CNAME, and it serves links with their domain kept in
 * the address bar (forwarding ends on fwd.<zone>). Cloudflare issues the
 * certificate. The first 100 custom hostnames are free, then billed per
 * hostname by Cloudflare.
 *
 * Turned on by three Cloud secrets:
 *   CLOUDFLARE_SAAS_ZONE_ID    your link zone (the one with the Worker)
 *   CLOUDFLARE_SAAS_API_TOKEN  that zone only: SSL and Certificates Edit
 *   SAAS_CNAME_TARGET          the fallback origin, e.g. links.fredirect.com
 * Without them, domains outside a connected Cloudflare account are forwarded.
 */

const API = "https://api.cloudflare.com/client/v4";

type Config = { zoneId: string; token: string; target: string };

function config(): Config | null {
  const zoneId = process.env.CLOUDFLARE_SAAS_ZONE_ID?.trim();
  const token = process.env.CLOUDFLARE_SAAS_API_TOKEN?.trim();
  const target = process.env.SAAS_CNAME_TARGET?.trim().toLowerCase();
  return zoneId && token && target ? { zoneId, token, target } : null;
}

export function saasConfigured(): boolean {
  return config() !== null;
}

type CustomHostname = {
  id: string;
  hostname: string;
  status?: string;
  ssl?: { status?: string; txt_name?: string; txt_value?: string };
  ownership_verification?: { type?: string; name?: string; value?: string };
};

type CfBody<T> = { success?: boolean; errors?: Array<{ message?: string }>; result?: T };

async function cf<T>(
  cfg: Config,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<CfBody<T>> {
  const res = await fetch(`${API}/zones/${cfg.zoneId}${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  return (await res.json().catch(() => ({}))) as CfBody<T>;
}

/** Pure: what the domain's owner still has to add, and whether it is live. */
export function saasState(
  row: CustomHostname,
  target: string,
): { active: boolean; records: DnsRecord[] } {
  const records: DnsRecord[] = [{ type: "CNAME", name: row.hostname, value: target }];
  const own = row.ownership_verification;
  if (row.status !== "active" && own?.type === "txt" && own.name && own.value)
    records.push({ type: "TXT", name: own.name, value: own.value });
  if (row.ssl?.status !== "active" && row.ssl?.txt_name && row.ssl.txt_value)
    records.push({ type: "TXT", name: row.ssl.txt_name, value: row.ssl.txt_value });
  return { active: row.status === "active" && row.ssl?.status === "active", records };
}

async function find(cfg: Config, hostname: string): Promise<CustomHostname | null> {
  const found = await cf<CustomHostname[]>(
    cfg,
    `/custom_hostnames?hostname=${encodeURIComponent(hostname)}`,
  );
  return found.result?.find((row) => row.hostname === hostname) ?? null;
}

/** Adds (or re-reads) the custom hostname. Null when SaaS mode is off or Cloudflare refused. */
export async function attachSaasHostname(
  hostname: string,
): Promise<{ active: boolean; records: DnsRecord[] } | { error: string } | null> {
  const cfg = config();
  if (!cfg) return null;
  const existing = await find(cfg, hostname);
  if (existing) return saasState(existing, cfg.target);
  const made = await cf<CustomHostname>(cfg, "/custom_hostnames", {
    method: "POST",
    body: { hostname, ssl: { method: "txt", type: "dv" } },
  });
  if (!made.result)
    return {
      error: made.errors?.map((e) => e.message).join("; ") || "Cloudflare did not add the hostname",
    };
  return saasState(made.result, cfg.target);
}

/** Current state of a custom hostname, or null when it is not one. */
export async function saasHostnameState(
  hostname: string,
): Promise<{ active: boolean; records: DnsRecord[] } | null> {
  const cfg = config();
  if (!cfg) return null;
  const row = await find(cfg, hostname).catch(() => null);
  return row ? saasState(row, cfg.target) : null;
}

export async function detachSaasHostname(hostname: string): Promise<void> {
  const cfg = config();
  if (!cfg) return;
  const row = await find(cfg, hostname).catch(() => null);
  if (row) await cf(cfg, `/custom_hostnames/${row.id}`, { method: "DELETE" }).catch(() => null);
}
