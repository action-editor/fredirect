import type { NextRequest } from "@/compat/next-server";
import { allowedRedirect, getConnectClient, secretMatches } from "@/lib/connect/clients";
import { redeemConnectCode } from "@/lib/connect/codes";
import { extractBearer, generateApiKey, getUserForApiKey } from "@/lib/mcp/api-key";
import { getServiceSupabase } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

/**
 * POST: an app's server trades a /connect code for an API key on that account.
 *   body { client_id, client_secret, code, redirect_uri } → { key, keyPrefix, account: { email } }
 * The key is returned this once; the account sees it in its API keys under the app's name.
 *
 * DELETE with `Authorization: Bearer ec_…`: the app disconnects, and that key stops working.
 */
export async function POST(request: NextRequest): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const client = getConnectClient(typeof body.client_id === "string" ? body.client_id : "");
  if (!client || !secretMatches(client, body.client_secret)) {
    return Response.json({ error: "invalid_client" }, { status: 401 });
  }
  const redirectUri = allowedRedirect(
    client,
    typeof body.redirect_uri === "string" ? body.redirect_uri : "",
  );
  const code = typeof body.code === "string" ? body.code : "";
  if (!redirectUri || !code) return Response.json({ error: "invalid_request" }, { status: 400 });

  const userId = await redeemConnectCode({ code, clientId: client.id, redirectUri });
  if (!userId) return Response.json({ error: "invalid_grant" }, { status: 400 });

  const supabase = getServiceSupabase();
  const generated = generateApiKey();
  const { error } = await supabase.from("api_keys").insert({
    user_id: userId,
    name: client.name.slice(0, 80),
    key_hash: generated.hash,
    key_prefix: generated.prefix,
    scopes: [`client:${client.id}`],
  });
  if (error) return Response.json({ error: "server_error" }, { status: 500 });
  const { data: user } = await supabase
    .from("users")
    .select("email")
    .eq("id", userId)
    .maybeSingle();
  return Response.json(
    { key: generated.key, keyPrefix: generated.prefix, account: { email: user?.email ?? null } },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function DELETE(request: NextRequest): Promise<Response> {
  if (!extractBearer(request.headers))
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  const caller = await getUserForApiKey(request);
  // Already gone counts as done.
  if (!caller) return Response.json({ revoked: true });
  await getServiceSupabase()
    .from("api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", caller.keyId)
    .eq("user_id", caller.userId);
  return Response.json({ revoked: true });
}
