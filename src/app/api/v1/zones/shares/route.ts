import type { NextRequest } from "@/compat/next-server";
import { authorizeLinks } from "@/lib/short-links/auth";
import { parseShareRole, setZoneShare } from "@/lib/short-links/domain-access";

export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest) {
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => ({}))) as {
    zoneId?: unknown;
    userId?: unknown;
    role?: unknown;
  };
  const zoneId = typeof body.zoneId === "string" ? body.zoneId : "";
  const memberId = typeof body.userId === "string" ? body.userId : "";
  if (!zoneId || !memberId)
    return Response.json({ error: "zoneId and userId are required" }, { status: 400 });
  const role = body.role == null ? null : parseShareRole(body.role);
  if (body.role != null && !role) return Response.json({ error: "Unknown role" }, { status: 400 });
  const saved = await setZoneShare(auth.userId, zoneId, memberId, role);
  if (!saved.ok) return Response.json({ error: saved.error }, { status: saved.status });
  return Response.json({ ok: true });
}
