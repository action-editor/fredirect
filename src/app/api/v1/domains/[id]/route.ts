import type { NextRequest } from "@/compat/next-server";
import { authorizeLinks } from "@/lib/short-links/auth";
import { removeCustomDomain } from "@/lib/short-links/domain-access";

export const dynamic = "force-dynamic";

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  const removed = await removeCustomDomain({
    userId: auth.userId,
    domainId: id,
  });
  if (!removed.ok) return Response.json({ error: removed.error }, { status: removed.status });
  return Response.json({ ok: true });
}
