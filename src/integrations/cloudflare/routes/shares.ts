/** PATCH /api/v1/cloudflare/shares: change someone's role on a connected Cloudflare account, or remove it (role: null). The sharing rules are core (lib/short-links/domain-access.ts). */
import type { NextRequest } from "@/compat/next-server";
import { authorizeLinks } from "@/lib/short-links/auth";
import {
	parseShareRole,
	setConnectionShare,
} from "@/lib/short-links/domain-access";

export async function PATCH(request: NextRequest) {
	const auth = await authorizeLinks(request);
	if (!auth.ok) return auth.response;
	const body = (await request.json().catch(() => ({}))) as {
		connectionId?: unknown;
		userId?: unknown;
		role?: unknown;
	};
	const connectionId =
		typeof body.connectionId === "string" ? body.connectionId : "";
	const memberId = typeof body.userId === "string" ? body.userId : "";
	if (!connectionId || !memberId)
		return Response.json(
			{ error: "connectionId and userId are required" },
			{ status: 400 },
		);
	const role = body.role == null ? null : parseShareRole(body.role);
	if (body.role != null && !role)
		return Response.json({ error: "Unknown role" }, { status: 400 });
	const saved = await setConnectionShare(
		auth.userId,
		connectionId,
		memberId,
		role,
	);
	if (!saved.ok)
		return Response.json({ error: saved.error }, { status: saved.status });
	return Response.json({ ok: true });
}
