import type { NextRequest } from "@/compat/next-server";
import { cookies } from "@/compat/next-headers";
import { readSessionCookie, SESSION_COOKIE } from "@/lib/auth/signing";
import { getServiceSupabase } from "@/lib/supabase/service";
import { generateApiKey } from "@/lib/mcp/api-key";

/**
 * Personal API Keys API (for remote MCP access at /api/mcp).
 *
 * GET    /api/api-keys           → list the caller's keys (prefix only, never the raw key)
 * POST   /api/api-keys           → create a key; returns the raw key exactly once
 * DELETE /api/api-keys?id=...     → revoke a key
 *
 * Authenticated with the ae_session signed cookie (same as the other
 * experience/GHL routes). The MCP server itself authenticates with the raw key
 * via Authorization: Bearer (see lib/mcp/api-key.ts).
 */

async function getInternalUser() {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE)?.value;
  return readSessionCookie(raw);
}

export async function GET() {
  const userId = await getInternalUser();
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = getServiceSupabase();
  const { data, error } = await supabase
    .from("api_keys")
    .select("id, name, key_prefix, last_used_at, revoked_at, created_at")
    .eq("user_id", userId)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ keys: data ?? [] });
}

export async function POST(request: NextRequest) {
  const userId = await getInternalUser();
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { name?: string } = {};
  try {
    body = await request.json();
  } catch {
    // Body is optional — a name is nice-to-have.
  }

  const supabase = getServiceSupabase();
  const { key, hash, prefix } = generateApiKey();
  const name = (body.name || "MCP Key").toString().slice(0, 80);

  const { data, error } = await supabase
    .from("api_keys")
    .insert({
      user_id: userId,
      name,
      key_hash: hash,
      key_prefix: prefix,
    })
    .select("id, name, key_prefix, created_at")
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  // The raw key is returned ONCE here and never stored.
  return Response.json({ key, record: data }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const userId = await getInternalUser();
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return Response.json({ error: "id required" }, { status: 400 });
  }

  const supabase = getServiceSupabase();
  const { error } = await supabase
    .from("api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ ok: true });
}
