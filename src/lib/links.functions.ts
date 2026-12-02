import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Public: resolve a slug to its destination URL and increment click count.
// Uses a server publishable client (anon, RLS-protected reads not needed —
// the SECURITY DEFINER function handles the lookup + increment atomically).
export const resolveSlug = createServerFn({ method: "GET" })
  .validator((data) => z.object({ slug: z.string().min(1).max(64) }).parse(data))
  .handler(async ({ data }) => {
    const SUPABASE_URL = process.env["SUPABASE_URL"]!;
    const SUPABASE_PUBLISHABLE_KEY = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const { createClient } = await import("@supabase/supabase-js");
    const client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: url, error } = await client.rpc("increment_clicks", {
      _slug: data.slug,
    });
    if (error) throw new Error(error.message);
    return url as string | null;
  });

export type LinkRow = {
  id: string;
  slug: string;
  url: string;
  clicks: number;
  created_at: string;
};

const slugSchema = z
  .string()
  .min(3)
  .max(32)
  .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens");

const urlSchema = z
  .string()
  .url("Enter a valid URL")
  .refine((v) => v.startsWith("http://") || v.startsWith("https://"), {
    message: "URL must start with http:// or https://",
  });

function randomSlug(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export const getLinks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("links")
      .select("id, slug, url, clicks, created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as LinkRow[];
  });

export const createLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) =>
    z
      .object({
        url: urlSchema,
        slug: slugSchema.optional().or(z.literal("")),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    let slug = data.slug && data.slug.length > 0 ? data.slug : randomSlug();

    // Ensure slug uniqueness (retry a few times for random slugs).
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const { data: existing } = await context.supabase
        .from("links")
        .select("id")
        .eq("slug", slug)
        .maybeSingle();
      if (!existing) break;
      if (data.slug && data.slug.length > 0) {
        throw new Error("That slug is already taken. Try another.");
      }
      slug = randomSlug();
    }

    const { data: row, error } = await context.supabase
      .from("links")
      .insert({ user_id: context.userId, slug, url: data.url })
      .select("id, slug, url, clicks, created_at")
      .single();
    if (error) throw new Error(error.message);
    return row as LinkRow;
  });

export const deleteLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("links").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { id: data.id };
  });
