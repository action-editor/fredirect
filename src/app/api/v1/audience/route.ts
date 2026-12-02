import type { NextRequest } from "@/compat/next-server";
import {
	audienceFields,
	audienceStatus,
	saveAudienceKey,
} from "@/lib/short-links/audience";
import { authorizeLinks } from "@/lib/short-links/auth";
import { getServiceSupabase } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
	const auth = await authorizeLinks(request);
	if (!auth.ok) return auth.response;
	const supabase = getServiceSupabase();
	const provider = request.nextUrl.searchParams.get("provider");
	const targetId = request.nextUrl.searchParams.get("targetId")?.trim() ?? "";
	if (
		(provider === "highlevel" || provider === "beehiiv") &&
		/^[A-Za-z0-9_-]{1,80}$/.test(targetId)
	) {
		const fields = await audienceFields(
			supabase,
			auth.userId,
			provider,
			targetId,
		);
		return Response.json({ fields });
	}
	return Response.json(await audienceStatus(supabase, auth.userId));
}

export async function PUT(request: NextRequest) {
	const body = (await request.json().catch(() => null)) as Record<
		string,
		unknown
	> | null;
	const auth = await authorizeLinks(request);
	if (!auth.ok) return auth.response;
	const provider = body?.provider;
	if (provider !== "beehiiv" && provider !== "highlevel")
		return Response.json(
			{ error: "Choose HighLevel or beehiiv" },
			{ status: 400 },
		);
	const apiKey = typeof body?.apiKey === "string" ? body.apiKey : "";
	const locationId =
		typeof body?.locationId === "string" ? body.locationId.trim() : "";
	if (provider === "highlevel" && !/^[A-Za-z0-9]{1,80}$/.test(locationId))
		return Response.json(
			{ error: "Enter the HighLevel sub-account id" },
			{ status: 400 },
		);
	const saved = await saveAudienceKey(
		getServiceSupabase(),
		auth.userId,
		provider,
		apiKey,
		provider === "highlevel" ? locationId : null,
	);
	if (!saved.ok) return Response.json({ error: saved.error }, { status: 400 });
	return Response.json({ ok: true });
}
