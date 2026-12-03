/**
 * One-time codes for the /connect flow. A code is handed to the app in its return address; the
 * app's server trades it, with the app's secret, for an API key (POST /api/connect/token). Only
 * the code's hash is stored, it lasts five minutes and works once. Server only.
 */
import { createHash, randomBytes } from "node:crypto";
import { getServiceSupabase } from "@/lib/supabase/service";

const TTL_MS = 5 * 60 * 1000;

const hashCode = (code: string) => createHash("sha256").update(code).digest("hex");

export async function createConnectCode(input: {
  userId: string;
  clientId: string;
  redirectUri: string;
}): Promise<string> {
  const code = `frc_${randomBytes(24).toString("base64url")}`;
  const { error } = await getServiceSupabase()
    .from("connect_codes")
    .insert({
      code_hash: hashCode(code),
      user_id: input.userId,
      client_id: input.clientId,
      redirect_uri: input.redirectUri,
      expires_at: new Date(Date.now() + TTL_MS).toISOString(),
    });
  if (error) throw new Error(error.message);
  return code;
}

/** The account a code was made for, once: the row is marked used in the same statement. */
export async function redeemConnectCode(input: {
  code: string;
  clientId: string;
  redirectUri: string;
}): Promise<string | null> {
  if (!input.code.startsWith("frc_")) return null;
  const { data, error } = await getServiceSupabase()
    .from("connect_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("code_hash", hashCode(input.code))
    .eq("client_id", input.clientId)
    .eq("redirect_uri", input.redirectUri)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("user_id")
    .maybeSingle();
  if (error || !data) return null;
  return String(data.user_id);
}
