import type { NextRequest } from "@/compat/next-server";
import { authorizeLinks } from "@/lib/short-links/auth";
import { getServiceSupabase } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  const { data, error } = await getServiceSupabase()
    .from("promoted_programs")
    .select("id, name, blurb, commission_text, signup_url, offer_url, tier_note")
    .eq("active", true)
    .order("position", { ascending: true });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ programs: data ?? [] });
}
