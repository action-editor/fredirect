/**
 * Reads and writes the site settings row (`site_settings`, id 1). Server only.
 *
 * Reads are kept for 30 seconds per server instance, so a change can take that
 * long to reach every page. Without the table (its SQL not run yet) the site
 * simply uses the defaults.
 */
import {
  type SiteBrand,
  type StoredSiteSettings,
  siteBrand,
  validateSiteSettings,
} from "@/lib/site-settings";
import { getServiceSupabase } from "@/lib/supabase/service";

const TTL_MS = 30_000;
let cached: { value: StoredSiteSettings; exp: number } | null = null;

export async function getStoredSiteSettings(): Promise<StoredSiteSettings> {
  if (cached && cached.exp > Date.now()) return cached.value;
  let value: StoredSiteSettings = {};
  try {
    const { data, error } = await getServiceSupabase()
      .from("site_settings")
      .select("settings")
      .eq("id", 1)
      .maybeSingle();
    if (error) throw error;
    if (data?.settings && typeof data.settings === "object") {
      // Re-checked on the way out too, so a hand-edited row cannot put bad values on pages.
      try {
        value = validateSiteSettings(data.settings);
      } catch (err) {
        console.error("[site-settings] stored row is invalid; using defaults", err);
      }
    }
  } catch (err) {
    console.error("[site-settings] read failed; using defaults", err);
  }
  cached = { value, exp: Date.now() + TTL_MS };
  return value;
}

export async function getSiteBrand(): Promise<SiteBrand> {
  return siteBrand(await getStoredSiteSettings());
}

/** Validates and saves. Throws an Error with a message for the admin. */
export async function saveSiteSettings(
  input: unknown,
  userId: string,
): Promise<StoredSiteSettings> {
  const value = validateSiteSettings(input);
  const { error } = await getServiceSupabase()
    .from("site_settings")
    .upsert({ id: 1, settings: value, updated_at: new Date().toISOString(), updated_by: userId });
  if (error) {
    console.error("[site-settings] save failed", error);
    throw new Error(
      /site_settings/.test(error.message)
        ? "The site_settings table is missing. Run supabase/migrations/20261203090000_site_settings.sql first (see the README)."
        : "Could not save the settings",
    );
  }
  cached = { value, exp: Date.now() + TTL_MS };
  return value;
}
