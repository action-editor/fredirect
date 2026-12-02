import type { NextRequest } from "@/compat/next-server";
import { authorizeLinks } from "@/lib/short-links/auth";
import { accessPanel } from "@/lib/short-links/domain-access";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  const panel = await accessPanel(auth.userId);
  return Response.json(panel);
}
