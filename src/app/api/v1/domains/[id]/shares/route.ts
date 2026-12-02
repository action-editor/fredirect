import type { NextRequest } from "@/compat/next-server";
import { authorizeLinks } from "@/lib/short-links/auth";
import { parseShareRole, setDomainShare } from "@/lib/short-links/domain-access";

export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => ({}))) as {
    userId?: unknown;
    role?: unknown;
  };
  const memberId = typeof body.userId === "string" ? body.userId : "";
  if (!memberId) return Response.json({ error: "userId is required" }, { status: 400 });
  const role = body.role == null ? null : parseShareRole(body.role);
  if (body.role != null && !role) return Response.json({ error: "Unknown role" }, { status: 400 });
  const saved = await setDomainShare(auth.userId, id, memberId, role);
  if (!saved.ok) return Response.json({ error: saved.error }, { status: saved.status });
  return Response.json({ ok: true });
}
