import type { NextRequest } from "@/compat/next-server";
import { publishLinkDnsForConnection } from "@/integrations/cloudflare";
import { authorizeLinks } from "@/lib/short-links/auth";
import {
	dnsConnectionFor,
	domainWritable,
} from "@/lib/short-links/domain-access";
import { getServiceSupabase } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

export async function POST(
	request: NextRequest,
	context: { params: Promise<{ id: string }> },
) {
	const { id } = await context.params;
	const auth = await authorizeLinks(request);
	if (!auth.ok) return auth.response;
	const supabase = getServiceSupabase();
	const { data } = await supabase
		.from("link_domains")
		.select("id, hostname, owner_user_id, kind, verification")
		.eq("id", id)
		.maybeSingle();
	if (
		!data ||
		data.kind !== "custom" ||
		!(await domainWritable(supabase, auth.userId, id))
	)
		return Response.json({ error: "Domain not found" }, { status: 404 });
	const records = Array.isArray(data.verification) ? data.verification : [];
	const connectionId = await dnsConnectionFor(
		auth.userId,
		String(data.hostname),
	);
	const dns = connectionId
		? await publishLinkDnsForConnection(
				connectionId,
				String(data.hostname),
				records.flatMap((row) => {
					if (!row || typeof row !== "object") return [];
					const record = row as {
						type?: unknown;
						name?: unknown;
						value?: unknown;
					};
					if (
						typeof record.type !== "string" ||
						typeof record.value !== "string"
					)
						return [];
					return [
						{
							type: record.type,
							name:
								typeof record.name === "string"
									? record.name
									: String(data.hostname),
							value: record.value,
						},
					];
				}),
			)
		: null;
	if (!dns)
		return Response.json(
			{ error: "Connect Cloudflare before publishing DNS" },
			{ status: 409 },
		);
	if (!dns.published)
		return Response.json(
			{ error: dns.error || "Could not publish DNS" },
			{ status: 502 },
		);
	return Response.json({ published: true, written: dns.written });
}
