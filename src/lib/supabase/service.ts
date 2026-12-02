import { createClient } from "@supabase/supabase-js";
import { fetchForKey, serviceRoleKey, supabaseUrl } from "@/lib/supabase/keys";

/** The service-role client (bypasses RLS). Server only. */
export function getServiceSupabase() {
  const key = serviceRoleKey();
  return createClient(supabaseUrl(), key, {
    global: { fetch: fetchForKey(key) },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
