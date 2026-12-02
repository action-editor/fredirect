/** POST / DELETE /api/v1/cloudflare/invites: invite someone to a connected Cloudflare account, or revoke it. The sharing rules are core (lib/short-links/domain-access.ts). */
import type { NextRequest } from "@/compat/next-server";
import { authorizeLinks } from "@/lib/short-links/auth";
import {
  mintCloudflareInvite,
  parseShareRole,
  revokeShareInvite,
} from "@/lib/short-links/domain-access";

export async function POST(request: NextRequest) {
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => ({}))) as {
    connectionId?: unknown;
    role?: unknown;
  };
  const connectionId = typeof body.connectionId === "string" ? body.connectionId : "";
  const role = parseShareRole(body.role) ?? "manager";
  if (!connectionId) return Response.json({ error: "connectionId is required" }, { status: 400 });
  const invite = await mintCloudflareInvite(auth.userId, connectionId, role);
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
  const revoked = await revokeShareInvite(auth.userId, "cloudflare", inviteId);
  if (!revoked.ok) return Response.json({ error: revoked.error }, { status: revoked.status });
  return Response.json({ ok: true });
}
