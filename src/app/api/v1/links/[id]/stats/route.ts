import type { NextRequest } from "@/compat/next-server";
import { authorizeLinks } from "@/lib/short-links/auth";
import { linkStats, loadOwnedLink } from "@/lib/short-links/store";
import { getServiceSupabase } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  const supabase = getServiceSupabase();
  const loaded = await loadOwnedLink(supabase, id, auth.userId);
  if (!loaded) return Response.json({ error: "Link not found" }, { status: 404 });
  const from = request.nextUrl.searchParams.get("from");
  const to = request.nextUrl.searchParams.get("to");
  const stats = await linkStats(supabase, id, from, to);
  return Response.json(stats);
}
