import type { NextRequest } from "@/compat/next-server";
import { postbackUrlForHost } from "@/lib/sites/fredirect-host";
import { authorizeLinks } from "@/lib/short-links/auth";
import { createLink, linkTraffic, listLinks, parseWriteBody } from "@/lib/short-links/store";
import { getServiceSupabase } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

/** The caller's links: owned, on a domain shared with them, or shared directly. */
export async function GET(request: NextRequest) {
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  const supabase = getServiceSupabase();
  const links = await listLinks(supabase, { ownerUserId: auth.userId });
  const host = request.headers.get("host") ?? "";
  const traffic = await linkTraffic(
    supabase,
    links.map((link) => link.id),
  );
  return Response.json({
    links: links.map((link) => ({
      ...link,
      postbackUrl: postbackUrlForHost(link.postbackUrl, host),
      traffic: traffic[link.id] ?? { clicks: 0, conversions: 0, amount: 0 },
    })),
  });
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
  const parsed = parseWriteBody(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  if (!parsed.value.domainId) return Response.json({ error: "Choose a domain" }, { status: 400 });
  const supabase = getServiceSupabase();
  const created = await createLink(supabase, auth.userId, {
    ...parsed.value,
    domainId: parsed.value.domainId,
  });
  if (!created.ok) return Response.json({ error: created.error }, { status: created.status });
  return Response.json(
    {
      link: {
        ...created.link,
        postbackUrl: postbackUrlForHost(
          created.link.postbackUrl,
          request.headers.get("host") ?? "",
        ),
      },
    },
    { status: 201 },
  );
}
