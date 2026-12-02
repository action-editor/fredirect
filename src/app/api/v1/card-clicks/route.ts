import type { NextRequest } from "@/compat/next-server";
import { recordCardClick } from "@/lib/short-links/store";

export const dynamic = "force-dynamic";

const cors = {
	"access-control-allow-origin": "*",
	"access-control-allow-methods": "POST, OPTIONS",
	"access-control-allow-headers": "content-type",
};

export function OPTIONS() {
	return new Response(null, { status: 204, headers: cors });
}

export async function POST(request: NextRequest) {
	let body: { cid?: unknown; itemId?: unknown };
	try {
		body = (await request.json()) as { cid?: unknown; itemId?: unknown };
	} catch {
		return Response.json(
			{ error: "Invalid JSON body" },
			{ status: 400, headers: cors },
		);
	}
	const cid = typeof body.cid === "string" ? body.cid : "";
	const itemId = typeof body.itemId === "string" ? body.itemId : "";
	if (!cid || !itemId)
		return Response.json(
			{ error: "cid and itemId are required" },
			{ status: 400, headers: cors },
		);
	const ok = await recordCardClick(cid, itemId);
	if (!ok)
		return Response.json(
			{ error: "Not found" },
			{ status: 404, headers: cors },
		);
	return Response.json({ ok: true }, { headers: cors });
}
