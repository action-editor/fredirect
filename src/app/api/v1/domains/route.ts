import type { NextRequest } from "@/compat/next-server";
import { authorizeLinks } from "@/lib/short-links/auth";
import { addCustomDomain } from "@/lib/short-links/domain-access";
import { listDomains } from "@/lib/short-links/store";
import { getServiceSupabase } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  const domains = await listDomains(getServiceSupabase(), auth.userId);
  return Response.json({ domains });
}

export async function POST(request: NextRequest) {
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const added = await addCustomDomain({
    userId: auth.userId,
    hostname: typeof body.hostname === "string" ? body.hostname : "",
  });
  if (!added.ok) return Response.json({ error: added.error }, { status: added.status });
  return Response.json(
    { domain: added.domain, records: added.records, dns: added.dns },
    { status: 201 },
  );
}
