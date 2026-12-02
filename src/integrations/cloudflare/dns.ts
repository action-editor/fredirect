import type { DnsRecord } from "@/lib/short-links/vercel";

const API = "https://api.cloudflare.com/client/v4";

export type CloudflareZone = {
	id: string;
	name: string;
	accountId: string | null;
	accountName: string | null;
};

const VERCEL_CNAME = "cname.vercel-dns.com";
const VERCEL_A = "76.76.21.21";

/** A DNS write this product is allowed to make: the Vercel redirect target, DNS-only. */
export function redirectDnsChange(
	record: DnsRecord,
	existing?: { content?: string; proxied?: boolean },
): "create" | "unproxy" | "skip" | "refuse" | "blocked" {
	const type = record.type.trim().toUpperCase();
	const value = record.value.trim().replace(/\.$/, "");
	const allowed =
		(type === "CNAME" && value.toLowerCase() === VERCEL_CNAME) ||
		(type === "A" && value === VERCEL_A) ||
		(type === "TXT" && value.toLowerCase().startsWith("vc-domain-verify"));
	if (!allowed) return "blocked";
	if (!existing) return "create";
	const current = (existing.content ?? "").trim().replace(/\.$/, "");
	if (current.toLowerCase() !== value.toLowerCase()) return "refuse";
	if (existing.proxied === true && (type === "A" || type === "CNAME"))
		return "unproxy";
	return "skip";
}

type CfBody = {
	success?: boolean;
	errors?: Array<{ message?: string }>;
	result?: unknown;
	result_info?: { total_pages?: number };
};

export function zoneCandidates(hostname: string): string[] {
	const labels = hostname
		.trim()
		.toLowerCase()
		.replace(/\.$/, "")
		.split(".")
		.filter(Boolean);
	const names: string[] = [];
	for (let i = 0; i <= labels.length - 2; i++)
		names.push(labels.slice(i).join("."));
	return names;
}

/** Cloudflare record name for a Vercel instruction on this hostname. */
export function cloudflareRecordName(
	hostname: string,
	record: DnsRecord,
	zone: string,
): string {
	const host = hostname.trim().toLowerCase().replace(/\.$/, "");
	const zoneName = zone.trim().toLowerCase().replace(/\.$/, "");
	const name = record.name.trim().toLowerCase().replace(/\.$/, "");
	if (!name || name === "@" || name === host) return host;
	if (name === zoneName) return zoneName;
	if (name.endsWith(`.${zoneName}`)) return name;
	return `${name}.${zoneName}`;
}

export function dnsRecordBody(
	hostname: string,
	zone: string,
	record: DnsRecord,
): {
	type: string;
	name: string;
	content: string;
	ttl: number;
	proxied?: boolean;
} {
	const type = record.type.trim().toUpperCase();
	const body: {
		type: string;
		name: string;
		content: string;
		ttl: number;
		proxied?: boolean;
	} = {
		type,
		name: cloudflareRecordName(hostname, record, zone),
		content: record.value.trim().replace(/\.$/, ""),
		ttl: 1,
	};
	if (type === "A" || type === "AAAA" || type === "CNAME") body.proxied = false;
	return body;
}

export function recordNeedsWrite(
	existing: { content?: string; proxied?: boolean } | undefined,
	desired: { content: string; proxied?: boolean },
): boolean {
	if (!existing) return true;
	const current = (existing.content ?? "").trim().replace(/\.$/, "");
	if (current !== desired.content) return true;
	return desired.proxied === false && existing.proxied === true;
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
		const { ok, body } = await cf(
			token,
			`/zones?name=${encodeURIComponent(name)}&per_page=1`,
		);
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

export async function listCloudflareZones(
	token: string,
): Promise<CloudflareZone[]> {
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

export async function cloudflareAccountName(
	token: string,
): Promise<string | null> {
	const { ok, body } = await cf(token, "/zones?per_page=1");
	if (!ok || !Array.isArray(body.result)) return null;
	const row = body.result[0] as { account?: { name?: string } } | undefined;
	return row?.account?.name?.trim() || null;
}

type ExistingRecord = { id?: string; content?: string; proxied?: boolean };

export async function publishCloudflareRecords(
	token: string,
	hostname: string,
	records: DnsRecord[],
): Promise<{ published: boolean; error?: string; written: number }> {
	const wanted = records.filter((row) => row.type.trim() && row.value.trim());
	if (wanted.length === 0)
		return { published: false, error: "No DNS records to publish", written: 0 };
	if (wanted.some((row) => redirectDnsChange(row) === "blocked"))
		return {
			published: false,
			error:
				"Only the Vercel redirect records can be published. Other DNS records are left unchanged.",
			written: 0,
		};
	const found = await findCloudflareZone(token, hostname);
	if (found.error && !found.zone) {
		return { published: false, error: found.error, written: 0 };
	}
	const zone = found.zone;
	if (!zone) {
		const apex = zoneCandidates(hostname).at(-1) ?? hostname;
		return {
			published: false,
			error: `Cloudflare has no zone for ${apex}`,
			written: 0,
		};
	}
	const errors: string[] = [];
	let written = 0;
	for (const record of wanted) {
		const desired = dnsRecordBody(hostname, zone.name, record);
		const listed = await cf(
			token,
			`/zones/${zone.id}/dns_records?type=${encodeURIComponent(desired.type)}&name=${encodeURIComponent(desired.name)}`,
		);
		if (!listed.ok) {
			errors.push(cfMessage(listed.body, `Could not read ${desired.name}`));
			continue;
		}
		const existing = (
			Array.isArray(listed.body.result) ? listed.body.result : []
		)[0] as ExistingRecord | undefined;
		const change = redirectDnsChange(record, existing);
		if (change === "skip") continue;
		if (change === "refuse") {
			errors.push(
				`${desired.type} ${desired.name} already points somewhere else and was left unchanged.`,
			);
			continue;
		}
		if (change === "blocked") {
			errors.push(
				`${desired.type} ${desired.name} is not a Vercel redirect record.`,
			);
			continue;
		}
		const saved =
			existing?.id && change === "unproxy"
				? await cf(token, `/zones/${zone.id}/dns_records/${existing.id}`, {
						method: "PUT",
						body: desired,
					})
				: await cf(token, `/zones/${zone.id}/dns_records`, {
						method: "POST",
						body: desired,
					});
		if (!saved.ok) {
			errors.push(
				cfMessage(
					saved.body,
					`Could not publish ${desired.type} ${desired.name}`,
				),
			);
			continue;
		}
		written += 1;
	}
	if (errors.length > 0) {
		return { published: false, error: errors.join(" "), written };
	}
	return { published: true, written };
}
