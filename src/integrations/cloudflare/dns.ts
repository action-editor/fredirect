const API = "https://api.cloudflare.com/client/v4";

export type CloudflareZone = {
  id: string;
  name: string;
  accountId: string | null;
  accountName: string | null;
};

type CfBody = {
  success?: boolean;
  errors?: Array<{ message?: string }>;
  result?: unknown;
  result_info?: { total_pages?: number };
};

export function zoneCandidates(hostname: string): string[] {
  const labels = hostname.trim().toLowerCase().replace(/\.$/, "").split(".").filter(Boolean);
  const names: string[] = [];
  for (let i = 0; i <= labels.length - 2; i++) names.push(labels.slice(i).join("."));
  return names;
}

function cfMessage(body: CfBody, fallback: string): string {
  const message = (body.errors ?? [])
    .map((row) => row.message?.trim())
    .filter(Boolean)
    .join("; ");
  return message || fallback;
}

async function cf(
  token: string,
  path: string,
  init?: { method?: string; body?: unknown },
): Promise<{ ok: boolean; body: CfBody }> {
  const res = await fetch(`${API}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const body = (await res.json().catch(() => ({}))) as CfBody;
  return { ok: res.ok && body.success !== false, body };
}

export async function findCloudflareZone(
  token: string,
  hostname: string,
): Promise<{ zone: CloudflareZone | null; error?: string }> {
  let failure: string | undefined;
  for (const name of zoneCandidates(hostname)) {
    const { ok, body } = await cf(token, `/zones?name=${encodeURIComponent(name)}&per_page=1`);
    if (!ok) {
      failure = cfMessage(body, "Could not read Cloudflare zones");
      continue;
    }
    failure = undefined;
    const row = Array.isArray(body.result) ? body.result[0] : null;
    if (!row || typeof row !== "object") continue;
    const zone = row as {
      id?: string;
      name?: string;
      account?: { id?: string; name?: string };
    };
    if (!zone.id || zone.name?.toLowerCase() !== name) continue;
    return {
      zone: {
        id: zone.id,
        name: zone.name,
        accountId: zone.account?.id?.trim() || null,
        accountName: zone.account?.name?.trim() || null,
      },
    };
  }
  return { zone: null, error: failure };
}

export async function listCloudflareZones(token: string): Promise<CloudflareZone[]> {
  const zones: CloudflareZone[] = [];
  for (let page = 1; page <= 20; page++) {
    const { ok, body } = await cf(token, `/zones?per_page=50&page=${page}`);
    if (!ok || !Array.isArray(body.result)) break;
    for (const row of body.result) {
      if (!row || typeof row !== "object") continue;
      const zone = row as {
        id?: string;
        name?: string;
        account?: { id?: string; name?: string };
      };
      if (!zone.id || !zone.name) continue;
      zones.push({
        id: zone.id,
        name: zone.name,
        accountId: zone.account?.id?.trim() || null,
        accountName: zone.account?.name?.trim() || null,
      });
    }
    const pages = body.result_info?.total_pages ?? 1;
    if (page >= pages || body.result.length === 0) break;
  }
  return zones;
}

export async function cloudflareAccountName(token: string): Promise<string | null> {
  const { ok, body } = await cf(token, "/zones?per_page=1");
  if (!ok || !Array.isArray(body.result)) return null;
  const row = body.result[0] as { account?: { name?: string } } | undefined;
  return row?.account?.name?.trim() || null;
}
