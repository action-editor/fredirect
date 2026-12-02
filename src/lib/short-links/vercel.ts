export type DnsRecord = { type: string; name: string; value: string };

type VercelConfig = { token: string; projectId: string; teamId: string | null };

function config(): VercelConfig | null {
	const token = process.env.VERCEL_TOKEN?.trim();
	const projectId = process.env.VERCEL_PROJECT_ID?.trim();
	if (!token || !projectId) return null;
	return {
		token,
		projectId,
		teamId:
			process.env.VERCEL_TEAM_ID?.trim() ||
			process.env.VERCEL_ORG_ID?.trim() ||
			null,
	};
}

function teamQuery(teamId: string | null): string {
	return teamId ? `?teamId=${encodeURIComponent(teamId)}` : "";
}

export function vercelConfigured(): boolean {
	return config() !== null;
}

type VercelDomain = {
	name?: string;
	verified?: boolean;
	verification?: Array<{
		type?: string;
		domain?: string;
		value?: string;
		reason?: string;
	}>;
};

function recordsFrom(domain: VercelDomain, hostname: string): DnsRecord[] {
	const fromApi = (domain.verification ?? [])
		.filter((row) => row.type && row.value)
		.map((row) => ({
			type: String(row.type),
			name: row.domain || hostname,
			value: String(row.value),
		}));
	if (fromApi.length > 0) return fromApi;
	const labels = hostname.split(".");
	if (labels.length > 2) {
		return [
			{
				type: "CNAME",
				name: labels.slice(0, -2).join("."),
				value: "cname.vercel-dns.com",
			},
		];
	}
	return [{ type: "A", name: "@", value: "76.76.21.21" }];
}

export async function attachVercelDomain(
	hostname: string,
): Promise<
	| { ok: true; records: DnsRecord[]; verified: boolean }
	| { ok: false; error: string }
> {
	const cfg = config();
	if (!cfg) return { ok: false, error: "Custom domains are not configured" };
	const headers = {
		Authorization: `Bearer ${cfg.token}`,
		"Content-Type": "application/json",
	};
	const base = `https://api.vercel.com/v10/projects/${encodeURIComponent(cfg.projectId)}/domains`;
	const created = await fetch(`${base}${teamQuery(cfg.teamId)}`, {
		method: "POST",
		headers,
		body: JSON.stringify({ name: hostname }),
	});
	if (!created.ok && created.status !== 409) {
		const text = await created.text();
		return {
			ok: false,
			error: text.slice(0, 300) || "Could not attach the domain",
		};
	}
	const read = await fetch(
		`https://api.vercel.com/v9/projects/${encodeURIComponent(cfg.projectId)}/domains/${encodeURIComponent(hostname)}${teamQuery(cfg.teamId)}`,
		{ headers },
	);
	if (!read.ok) {
		return {
			ok: false,
			error: "The domain was added but its DNS records could not be read",
		};
	}
	const body = (await read.json()) as VercelDomain;
	return {
		ok: true,
		records: recordsFrom(body, hostname),
		verified: Boolean(body.verified),
	};
}

export async function detachVercelDomain(hostname: string): Promise<void> {
	const cfg = config();
	if (!cfg) return;
	await fetch(
		`https://api.vercel.com/v9/projects/${encodeURIComponent(cfg.projectId)}/domains/${encodeURIComponent(hostname)}${teamQuery(cfg.teamId)}`,
		{
			method: "DELETE",
			headers: { Authorization: `Bearer ${cfg.token}` },
		},
	).catch(() => null);
}

export async function verifyVercelDomain(
	hostname: string,
): Promise<
	| { ok: true; verified: boolean; records: DnsRecord[] }
	| { ok: false; error: string }
> {
	const cfg = config();
	if (!cfg) return { ok: false, error: "Custom domains are not configured" };
	const headers = {
		Authorization: `Bearer ${cfg.token}`,
		"Content-Type": "application/json",
	};
	const url = `https://api.vercel.com/v9/projects/${encodeURIComponent(cfg.projectId)}/domains/${encodeURIComponent(hostname)}/verify${teamQuery(cfg.teamId)}`;
	const res = await fetch(url, { method: "POST", headers });
	const body = (await res.json().catch(() => ({}))) as VercelDomain;
	if (!res.ok && !body.verified) {
		return {
			ok: true,
			verified: false,
			records: recordsFrom(body, hostname),
		};
	}
	return {
		ok: true,
		verified: Boolean(body.verified),
		records: recordsFrom(body, hostname),
	};
}
