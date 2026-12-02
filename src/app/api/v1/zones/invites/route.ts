import type { NextRequest } from "@/compat/next-server";
import { authorizeLinks } from "@/lib/short-links/auth";
import { mintZoneInvite, parseShareRole, revokeShareInvite } from "@/lib/short-links/domain-access";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => ({}))) as {
    zoneId?: unknown;
    role?: unknown;
  };
  const zoneId = typeof body.zoneId === "string" ? body.zoneId : "";
  const role = parseShareRole(body.role) ?? "manager";
  if (!zoneId) return Response.json({ error: "zoneId is required" }, { status: 400 });
  const invite = await mintZoneInvite(auth.userId, zoneId, role);
  if (!invite.ok) return Response.json({ error: invite.error }, { status: invite.status });
  return Response.json({ url: invite.url }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => ({}))) as {
    inviteId?: unknown;
  };
  const inviteId = typeof body.inviteId === "string" ? body.inviteId : "";
  if (!inviteId) return Response.json({ error: "inviteId is required" }, { status: 400 });
  const revoked = await revokeShareInvite(auth.userId, "zone", inviteId);
  if (!revoked.ok) return Response.json({ error: revoked.error }, { status: revoked.status });
  return Response.json({ ok: true });
}
