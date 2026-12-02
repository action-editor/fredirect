/**
 * AI Studio Cloud's Supabase settings. The URL and publishable key are in the
 * committed .env (Cloud writes it); the service-role key exists only at run
 * time. New-style keys (`sb_publishable_…`, `sb_secret_…`) are not JWTs: they
 * go in the `apikey` header and never as a bearer token, as Cloud's own
 * clients do (src/integrations/supabase/client.server.ts).
 */
import { supabaseFetch } from "@/lib/supabase/fetch";

export function supabaseUrl(): string {
  const url = process.env.SUPABASE_URL;
  if (!url) throw new Error("Missing Cloud environment variable SUPABASE_URL");
  return url;
}

export function publishableKey(): string {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!key) throw new Error("Missing Cloud environment variable SUPABASE_PUBLISHABLE_KEY");
  return key;
}

export function serviceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Missing Cloud environment variable SUPABASE_SERVICE_ROLE_KEY");
  return key;
}

function isNewApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

/** fetch with the deadline (lib/supabase/fetch.ts) and the key in `apikey`. */
export function fetchForKey(key: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) new Headers(init.headers).forEach((value, name) => headers.set(name, value));
    if (isNewApiKey(key) && headers.get("Authorization") === `Bearer ${key}`)
      headers.delete("Authorization");
    headers.set("apikey", key);
    return supabaseFetch(input, { ...init, headers });
  };
}
