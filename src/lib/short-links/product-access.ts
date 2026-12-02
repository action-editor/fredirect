import { getServiceSupabase } from "@/lib/supabase/service";

/**
 * Short links are for every signed-in account: `allowed` and `member` are
 * both whether the account exists. (`member` once told a links-only plan
 * holder from a member of the app; every account is a member now.)
 */
export async function shortLinkSession(internalUserId: string): Promise<{
  allowed: boolean;
  member: boolean;
}> {
  if (!internalUserId) return { allowed: false, member: false };
  const { data } = await getServiceSupabase()
    .from("users")
    .select("id")
    .eq("id", internalUserId)
    .maybeSingle();
  return data ? { allowed: true, member: true } : { allowed: false, member: false };
}

export async function internalUserHasShortLinkAccess(internalUserId: string): Promise<boolean> {
  return (await shortLinkSession(internalUserId)).allowed;
}

/**
 * The MCP catalog an account sees. Every account gets the full catalog; the
 * links-only catalog was for accounts that held only the link plan.
 */
export async function mcpCatalogForUser(_internalUserId: string): Promise<"full" | "links"> {
  return "full";
}
