import type { NextRequest } from "@/compat/next-server";
import { postbackUrlForHost } from "@/lib/sites/fredirect-host";
import { authorizeLinks } from "@/lib/short-links/auth";
import {
	deleteLink,
	loadOwnedLink,
	parseWriteBody,
	updateLink,
} from "@/lib/short-links/store";
import { getServiceSupabase } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

export async function GET(
	request: NextRequest,
	context: { params: Promise<{ id: string }> },
) {
	const { id } = await context.params;
	const auth = await authorizeLinks(request);
	if (!auth.ok) return auth.response;
	const loaded = await loadOwnedLink(getServiceSupabase(), id, auth.userId);
	if (!loaded)
		return Response.json({ error: "Link not found" }, { status: 404 });
	return Response.json({
		link: {
			...loaded.view,
			postbackUrl: postbackUrlForHost(
				loaded.view.postbackUrl,
				request.headers.get("host") ?? "",
			),
		},
	});
}

export async function PATCH(
	request: NextRequest,
	context: { params: Promise<{ id: string }> },
) {
	const { id } = await context.params;
	const auth = await authorizeLinks(request);
	if (!auth.ok) return auth.response;
	let body: Record<string, unknown>;
	try {
		body = (await request.json()) as Record<string, unknown>;
	} catch {
		return Response.json({ error: "Invalid JSON body" }, { status: 400 });
	}
	const parsed = parseWriteBody(body);
	if (!parsed.ok)
		return Response.json({ error: parsed.error }, { status: 400 });
	if (!parsed.value.domainId)
		return Response.json({ error: "Choose a domain" }, { status: 400 });
	const updated = await updateLink(getServiceSupabase(), auth.userId, id, {
		...parsed.value,
		domainId: parsed.value.domainId,
	});
	if (!updated.ok)
		return Response.json({ error: updated.error }, { status: updated.status });
	return Response.json({
		link: {
			...updated.link,
			postbackUrl: postbackUrlForHost(
				updated.link.postbackUrl,
				request.headers.get("host") ?? "",
			),
		},
	});
}

export async function DELETE(
	request: NextRequest,
	context: { params: Promise<{ id: string }> },
) {
	const { id } = await context.params;
	const auth = await authorizeLinks(request);
	if (!auth.ok) return auth.response;
	const removed = await deleteLink(getServiceSupabase(), auth.userId, id);
	if (!removed)
		return Response.json({ error: "Link not found" }, { status: 404 });
	return Response.json({ ok: true });
}
