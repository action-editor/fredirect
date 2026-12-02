import type { NextRequest } from "@/compat/next-server";
import { authorizeLinks } from "@/lib/short-links/auth";
import { rememberCustomHost } from "@/lib/short-links/hosts";
import { verifyVercelDomain } from "@/lib/short-links/vercel";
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
		.select("id, hostname, owner_user_id, kind")
		.eq("id", id)
		.eq("owner_user_id", auth.userId)
		.maybeSingle();
	if (!data || data.kind !== "custom")
		return Response.json({ error: "Domain not found" }, { status: 404 });
	const hostname = String(data.hostname);
	const checked = await verifyVercelDomain(hostname);
	if (!checked.ok)
		return Response.json({ error: checked.error }, { status: 503 });
	const status = checked.verified ? "active" : "pending";
	await supabase
		.from("link_domains")
		.update({
			status,
			verification: checked.records,
			updated_at: new Date().toISOString(),
		})
		.eq("id", id);
	rememberCustomHost(hostname, checked.verified ? hostname : null);
	return Response.json({ status, records: checked.records });
}
