import type { NextRequest } from "@/compat/next-server";
import { authorizeLinks } from "@/lib/short-links/auth";
import {
  mintDomainInvite,
  parseShareRole,
  revokeShareInvite,
} from "@/lib/short-links/domain-access";
import { getServiceSupabase } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => ({}))) as {
    role?: unknown;
  };
  const role = parseShareRole(body.role) ?? "manager";
  const invite = await mintDomainInvite(auth.userId, id, role);
  if (!invite.ok) return Response.json({ error: invite.error }, { status: invite.status });
  return Response.json({ url: invite.url }, { status: 201 });
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const auth = await authorizeLinks(request);
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => ({}))) as {
    inviteId?: unknown;
  };
  const inviteId = typeof body.inviteId === "string" ? body.inviteId : "";
  if (!inviteId) return Response.json({ error: "inviteId is required" }, { status: 400 });
  const { data } = await getServiceSupabase()
    .from("link_domain_invites")
    .select("domain_id")
    .eq("id", inviteId)
    .maybeSingle();
  if (!data || String(data.domain_id) !== id)
    return Response.json({ error: "Invite not found" }, { status: 404 });
  const revoked = await revokeShareInvite(auth.userId, "domain", inviteId);
  if (!revoked.ok) return Response.json({ error: revoked.error }, { status: revoked.status });
  return Response.json({ ok: true });
}
