import type { NextRequest } from "@/compat/next-server";
import { authorizeLinks } from "@/lib/short-links/auth";
import { checkFraming } from "@/lib/short-links/frame-check";
import { cleanHttpUrl } from "@/lib/short-links/rules";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const url = cleanHttpUrl(body.url);
  if (!url)
    return Response.json({ error: "URL must start with http:// or https://" }, { status: 400 });
  const result = await checkFraming(url);
  return Response.json(result);
}
