import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The newsletter box on sign-in and sign-up. A tick records `users.email_opt_in`
 * and subscribes the address on beehiiv when fRedirect has a publication set up
 * (Cloud secrets `BEEHIIV_API_KEY` and `BEEHIIV_PUBLICATION_ID`). An empty box
 * records "no" for a new account and changes nothing for an existing one: it
 * never unsubscribes anyone.
 */

/** Pure: `updates` as sent by the form (boolean) or a query string ("1"). */
export function updatesFlag(value: unknown): boolean {
  if (value === true) return true;
  if (typeof value !== "string") return false;
  const v = value.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

/** Pure: whether the box starts ticked. Ticked in the United States only; elsewhere the person ticks it. */
export function updatesBoxStartsTicked(country: string | null | undefined): boolean {
  return (country ?? "").trim().toUpperCase() === "US";
}

async function subscribeOnBeehiiv(email: string): Promise<void> {
  const apiKey = process.env.BEEHIIV_API_KEY?.trim();
  const publicationId = process.env.BEEHIIV_PUBLICATION_ID?.trim();
  if (!apiKey || !publicationId) return;
  const res = await fetch(
    `https://api.beehiiv.com/v2/publications/${publicationId}/subscriptions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        email,
        reactivate_existing: true,
        send_welcome_email: true,
        double_opt_override: "off",
        utm_source: "fredirect",
      }),
    },
  );
  if (!res.ok) console.warn("[newsletter] beehiiv subscribe failed", res.status);
}

/** Records the choice made at sign-in. Never throws: a newsletter problem must not stop a sign-in. */
export async function applyNewsletterChoice(
  service: SupabaseClient,
  opts: { internalUserId: string; email: string; updates: boolean; created: boolean },
): Promise<void> {
  try {
    if (opts.updates) {
      await service.from("users").update({ email_opt_in: true }).eq("id", opts.internalUserId);
      await subscribeOnBeehiiv(opts.email);
    } else if (opts.created) {
      await service.from("users").update({ email_opt_in: false }).eq("id", opts.internalUserId);
    }
  } catch (err) {
    console.warn("[newsletter] choice not recorded", err);
  }
}
