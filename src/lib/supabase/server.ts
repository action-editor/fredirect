import { createServerClient } from "@supabase/ssr";
import { cookies } from "@/compat/next-headers";
import { fetchForKey, publishableKey, supabaseUrl } from "@/lib/supabase/keys";

/**
 * Supabase Auth for one request, with its state (the PKCE verifier, a
 * session in flight) in `sb-*` cookies. Only the /api/auth routes use it, and
 * they drop those cookies once the `fr_session` cookie is set.
 */
export async function createClient() {
  const cookieStore = await cookies();
  const key = publishableKey();
  return createServerClient(supabaseUrl(), key, {
    global: { fetch: fetchForKey(key) },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
      },
    },
  });
}
