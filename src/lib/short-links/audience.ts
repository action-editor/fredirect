import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { linkTags } from "@/lib/short-links/attribution";
import type { OptInConfig } from "@/lib/short-links/opt-in";
import { getServiceSupabase } from "@/lib/supabase/service";

const SECRET_VERSION = "v1";

export type AudienceTarget = { id: string; name: string };
export type AudienceField = { id: string; label: string };

function tokenKey(): Buffer | null {
  const raw = process.env.SESSION_SECRET?.trim();
  if (!raw) return null;
  return createHash("sha256").update(`audience-key:${raw}`).digest();
}

export function encryptAudienceSecret(plain: string): string {
  const key = tokenKey();
  if (!key) throw new Error("GHL_SHARED_SECRET is required");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${SECRET_VERSION}.${Buffer.concat([iv, tag, ciphertext]).toString("base64url")}`;
}

export function decryptAudienceSecret(stored: string): string {
  const key = tokenKey();
  if (!key) throw new Error("GHL_SHARED_SECRET is required");
  const [version, payload] = stored.split(".");
  if (version !== SECRET_VERSION || !payload) throw new Error("Unrecognized audience credential");
  const buf = Buffer.from(payload, "base64url");
  if (buf.length < 12 + 16 + 1) throw new Error("Audience credential is truncated");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const ciphertext = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

type KeyRow = { secret: string; account_ref: string | null };

async function keyFor(
  supabase: SupabaseClient,
  userId: string,
  provider: "beehiiv" | "highlevel",
): Promise<KeyRow | null> {
  const { data } = await supabase
    .from("link_audience_keys")
    .select("secret, account_ref")
    .eq("user_id", userId)
    .eq("provider", provider)
    .maybeSingle();
  return (data as KeyRow | null) ?? null;
}

function beehiivKey(row: KeyRow | null): string | null {
  if (!row) return null;
  try {
    const plain = decryptAudienceSecret(row.secret).trim();
    return plain || null;
  } catch {
    return null;
  }
}

async function beehiivGet(
  apiKey: string,
  path: string,
): Promise<{ ok: true; json: unknown } | { ok: false; error: string }> {
  const res = await fetch(`https://api.beehiiv.com/v2${path}`, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
  });
  const json = (await res.json().catch(() => null)) as {
    message?: string;
    errors?: Array<{ message?: string }>;
  } | null;
  if (!res.ok) {
    const message = json?.errors?.[0]?.message || json?.message || "beehiiv rejected the key";
    return { ok: false, error: message.slice(0, 180) };
  }
  return { ok: true, json };
}

export async function saveAudienceKey(
  supabase: SupabaseClient,
  userId: string,
  provider: "beehiiv" | "highlevel",
  apiKey: string,
  accountRef: string | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const trimmed = apiKey.trim();
  if (trimmed.length < 12 || trimmed.length > 400)
    return { ok: false, error: "That API key does not look valid" };
  if (provider === "beehiiv") {
    const check = await beehiivGet(trimmed, "/publications?limit=1");
    if (!check.ok) return check;
  } else if (accountRef) {
    const res = await fetch(
      `https://services.leadconnectorhq.com/locations/${encodeURIComponent(accountRef)}/customFields`,
      {
        headers: {
          Accept: "application/json",
          Version: "2021-07-28",
          Authorization: `Bearer ${trimmed}`,
        },
      },
    );
    if (!res.ok) return { ok: false, error: "HighLevel did not accept that token" };
  }
  const { error } = await supabase.from("link_audience_keys").upsert(
    {
      user_id: userId,
      provider,
      secret: encryptAudienceSecret(trimmed),
      account_ref: accountRef,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,provider" },
  );
  if (error) return { ok: false, error: "Could not save that key" };
  return { ok: true };
}

/** The HighLevel sub-account of the saved Private Integration token, if any. */
async function highlevelLocations(
  supabase: SupabaseClient,
  userId: string,
): Promise<AudienceTarget[]> {
  const saved = await keyFor(supabase, userId, "highlevel");
  return saved?.account_ref ? [{ id: saved.account_ref, name: saved.account_ref }] : [];
}

export async function audienceStatus(
  supabase: SupabaseClient,
  userId: string,
): Promise<{
  highlevel: { locations: AudienceTarget[] };
  beehiiv: { connected: boolean; publications: AudienceTarget[] };
}> {
  const locations = await highlevelLocations(supabase, userId);
  const row = await keyFor(supabase, userId, "beehiiv");
  const apiKey = beehiivKey(row);
  if (!apiKey)
    return {
      highlevel: { locations },
      beehiiv: { connected: false, publications: [] },
    };
  const listed = await beehiivGet(apiKey, "/publications?limit=100");
  const publications: AudienceTarget[] = [];
  if (listed.ok && listed.json && typeof listed.json === "object") {
    const data = (listed.json as { data?: unknown }).data;
    if (Array.isArray(data)) {
      for (const item of data) {
        if (!item || typeof item !== "object") continue;
        const pub = item as { id?: string; name?: string };
        if (pub.id) publications.push({ id: pub.id, name: pub.name || pub.id });
      }
    }
  }
  return {
    highlevel: { locations },
    beehiiv: { connected: true, publications },
  };
}

export async function audienceFields(
  supabase: SupabaseClient,
  userId: string,
  provider: "highlevel" | "beehiiv",
  targetId: string,
): Promise<AudienceField[]> {
  if (provider === "beehiiv") {
    const apiKey = beehiivKey(await keyFor(supabase, userId, "beehiiv"));
    if (!apiKey) return [];
    const listed = await beehiivGet(
      apiKey,
      `/publications/${encodeURIComponent(targetId)}/custom_fields`,
    );
    if (!listed.ok || !listed.json || typeof listed.json !== "object") return [];
    const data = (listed.json as { data?: unknown }).data;
    if (!Array.isArray(data)) return [];
    return data.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const field = item as { display?: string; name?: string };
      const label = field.display || field.name;
      if (!label) return [];
      return [{ id: `cf:${label}`, label }];
    });
  }
  try {
    const res = await highlevelRequest(
      supabase,
      userId,
      targetId,
      `/locations/${encodeURIComponent(targetId)}/customFields`,
      { method: "GET" },
    );
    if (!res) return [];
    const json = (await res.json().catch(() => null)) as {
      customFields?: Array<{ id?: string; name?: string }>;
    } | null;
    return (json?.customFields ?? []).flatMap((field) =>
      field.id && field.name ? [{ id: `cf:${field.id}`, label: field.name }] : [],
    );
  } catch {
    return [];
  }
}

async function highlevelRequest(
  supabase: SupabaseClient,
  userId: string,
  locationId: string,
  path: string,
  init: RequestInit,
): Promise<Response | null> {
  const saved = await keyFor(supabase, userId, "highlevel");
  if (saved?.account_ref === locationId) {
    const token = beehiivKey(saved);
    if (!token) return null;
    return fetch(`https://services.leadconnectorhq.com${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Version: "2021-07-28",
        Authorization: `Bearer ${token}`,
        ...init.headers,
      },
    });
  }
  // Only the sub-account of the saved token: fRedirect has no HighLevel app connection.
  return null;
}

export async function assertOptInTarget(
  supabase: SupabaseClient,
  userId: string,
  optIn: OptInConfig,
): Promise<string | null> {
  if (optIn.mode !== "form" || !optIn.provider || !optIn.targetId) return null;
  if (optIn.provider === "beehiiv") {
    const status = await audienceStatus(supabase, userId);
    if (!status.beehiiv.connected) return "Add a beehiiv API key before sending signups there";
    if (!status.beehiiv.publications.some((row) => row.id === optIn.targetId))
      return "Choose a beehiiv publication on this account";
    return null;
  }
  const locations = await highlevelLocations(supabase, userId);
  if (!locations.some((row) => row.id === optIn.targetId))
    return "Choose a HighLevel sub-account this account can use";
  return null;
}

export type OptInAnswers = {
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  custom: Array<{ id: string; value: string }>;
};

export async function beehiivSubscribersForLink(
  userId: string,
  publicationId: string,
  linkId: string,
): Promise<{ count: number; partial: boolean } | null> {
  const supabase = getServiceSupabase();
  const apiKey = beehiivKey(await keyFor(supabase, userId, "beehiiv"));
  if (!apiKey) return null;
  let cursor = "";
  let count = 0;
  for (let page = 0; page < 10; page += 1) {
    const query = new URLSearchParams({ limit: "100" });
    query.append("expand[]", "tags");
    if (cursor) query.set("cursor", cursor);
    const listed = await beehiivGet(
      apiKey,
      `/publications/${encodeURIComponent(publicationId)}/subscriptions?${query}`,
    );
    if (!listed.ok || !listed.json || typeof listed.json !== "object")
      return page === 0 ? null : { count, partial: true };
    const body = listed.json as {
      data?: Array<{
        utm_campaign?: string | null;
        utm_content?: string | null;
        tags?: string[] | null;
      }>;
      has_more?: boolean;
      next_cursor?: string | null;
    };
    const mark = `fredirect-${linkId}`;
    for (const row of body.data ?? []) {
      if (row.tags?.includes(mark) || row.utm_campaign === linkId || row.utm_content === linkId)
        count += 1;
    }
    if (!body.has_more || !body.next_cursor) return { count, partial: false };
    cursor = body.next_cursor;
  }
  return { count, partial: true };
}

async function tagBeehiivSubscriber(
  apiKey: string,
  publicationId: string,
  subscriptionId: string,
  linkId: string,
): Promise<void> {
  await fetch(
    `https://api.beehiiv.com/v2/publications/${encodeURIComponent(publicationId)}/subscriptions/${encodeURIComponent(subscriptionId)}/tags`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ tags: linkTags(linkId) }),
    },
  ).catch(() => null);
}

export async function deliverOptIn(
  userId: string,
  optIn: OptInConfig,
  answers: OptInAnswers,
  linkId: string,
  utm: Record<string, string> = {},
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (optIn.mode !== "form" || !optIn.provider || !optIn.targetId)
    return { ok: false, error: "This link is not collecting an opt-in" };
  const supabase = getServiceSupabase();
  if (optIn.provider === "beehiiv") {
    const apiKey = beehiivKey(await keyFor(supabase, userId, "beehiiv"));
    if (!apiKey) return { ok: false, error: "beehiiv is not connected" };
    const custom_fields = answers.custom
      .filter((field) => field.id.startsWith("cf:") && field.value)
      .map((field) => ({ name: field.id.slice(3), value: field.value }));
    const res = await fetch(
      `https://api.beehiiv.com/v2/publications/${encodeURIComponent(optIn.targetId)}/subscriptions`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: answers.email,
          reactivate_existing: true,
          send_welcome_email: true,
          utm_source: utm.utm_source,
          utm_medium: utm.utm_medium,
          utm_campaign: utm.utm_campaign,
          utm_term: utm.utm_term,
          utm_content: utm.utm_content,
          custom_fields,
        }),
      },
    );
    const created = (await res.json().catch(() => null)) as {
      data?: { id?: string };
      message?: string;
      errors?: Array<{ message?: string }>;
    } | null;
    if (res.ok || res.status === 409) {
      let subscriptionId = created?.data?.id ?? "";
      if (!subscriptionId) {
        const found = await beehiivGet(
          apiKey,
          `/publications/${encodeURIComponent(optIn.targetId)}/subscriptions?email=${encodeURIComponent(answers.email)}&limit=1`,
        );
        if (found.ok) {
          const row = (found.json as { data?: Array<{ id?: string }> }).data?.[0];
          subscriptionId = row?.id ?? "";
        }
      }
      if (subscriptionId)
        await tagBeehiivSubscriber(apiKey, optIn.targetId, subscriptionId, linkId);
      return { ok: true };
    }
    return {
      ok: false,
      error: (
        created?.errors?.[0]?.message ||
        created?.message ||
        "beehiiv did not accept this signup"
      ).slice(0, 180),
    };
  }
  const customFields = answers.custom
    .filter((field) => field.id.startsWith("cf:") && field.value)
    .map((field) => ({ id: field.id.slice(3), field_value: field.value }));
  const res = await highlevelRequest(supabase, userId, optIn.targetId, "/contacts/upsert", {
    method: "POST",
    body: JSON.stringify({
      locationId: optIn.targetId,
      email: answers.email,
      firstName: answers.firstName,
      lastName: answers.lastName,
      phone: answers.phone,
      tags: linkTags(linkId),
      ...(Object.keys(utm).length > 0
        ? {
            attributionSource: {
              utmSource: utm.utm_source,
              utmMedium: utm.utm_medium,
              utmCampaign: utm.utm_campaign,
              utmContent: utm.utm_content,
              utmTerm: utm.utm_term,
            },
          }
        : {}),
      customFields,
    }),
  });
  if (!res) return { ok: false, error: "HighLevel is not connected" };
  if (res.ok) return { ok: true };
  const json = (await res.json().catch(() => null)) as {
    message?: string;
  } | null;
  return {
    ok: false,
    error: (json?.message || "HighLevel did not accept this signup").slice(0, 180),
  };
}
