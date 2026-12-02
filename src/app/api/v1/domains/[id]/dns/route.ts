import type { NextRequest } from "@/compat/next-server";
import { forwardLinkDomainForConnection } from "@/integrations/cloudflare";
import { authorizeLinks } from "@/lib/short-links/auth";
import {
	dnsConnectionFor,
	domainWritable,
} from "@/lib/short-links/domain-access";
import { rememberCustomHost } from "@/lib/short-links/hosts";
import { isLinkZoneHost } from "@/lib/short-links/link-hosting";
import { getServiceSupabase } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

/** Writes (or repairs) the forwarding rule in the Cloudflare account that holds the domain. */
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
		.select("id, hostname, owner_user_id, kind")
		.eq("id", id)
		.maybeSingle();
	if (
		!data ||
		data.kind !== "custom" ||
		!(await domainWritable(supabase, auth.userId, id))
	)
		return Response.json({ error: "Domain not found" }, { status: 404 });
	const hostname = String(data.hostname);
	if (isLinkZoneHost(hostname)) return Response.json({ published: true, written: 0 });
	const connectionId = await dnsConnectionFor(auth.userId, hostname);
	const dns = connectionId
		? await forwardLinkDomainForConnection(connectionId, hostname)
		: null;
	if (!dns)
		return Response.json(
			{ error: "Connect Cloudflare before publishing DNS" },
			{ status: 409 },
		);
	if (!dns.published)
		return Response.json(
			{ error: dns.error || "Could not set up forwarding" },
			{ status: 502 },
		);
	await supabase
		.from("link_domains")
		.update({ status: "active", verification: [], updated_at: new Date().toISOString() })
		.eq("id", id);
	rememberCustomHost(hostname, hostname);
	return Response.json({ published: true, written: dns.written });
}
