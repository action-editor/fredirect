import type { ExpireUnit } from "@/lib/short-links/expiry";
import type { DeviceClass } from "@/lib/short-links/rules";
import { cleanHttpUrl, isUnsafeFetchHost } from "@/lib/short-links/rules";

export type WebhookEvent = "click" | "conversion" | "subscription";

export type WebhookFields = {
  all: string | null;
  mobile: string | null;
  tablet: string | null;
  desktop: string | null;
  agent: string | null;
  conversion: string | null;
  subscription: string | null;
};

export type WebhookRow = {
  event: WebhookEvent;
  device: DeviceClass | null;
  url: string;
};

export type LinkWebhookPayload = {
  event: WebhookEvent;
  linkId: string;
  cid: string | null;
  device: string | null;
  country: string | null;
  ip: string | null;
  referrer: string | null;
  source: string | null;
  destination: string | null;
  clickedAt: string;
  userAgent: string | null;
  amount: number | null;
  currency: string | null;
  txid: string | null;
  /** Signup answers on a subscription event. Null for a click or a sale. */
  fields: Record<string, string> | null;
};

const EMPTY_FIELDS: WebhookFields = {
  all: null,
  mobile: null,
  tablet: null,
  desktop: null,
  agent: null,
  conversion: null,
  subscription: null,
};

export function emptyWebhookFields(): WebhookFields {
  return { ...EMPTY_FIELDS };
}

export function webhookUrlOk(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const url = cleanHttpUrl(raw);
  if (!url || !url.startsWith("https://")) return null;
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    return null;
  }
  if (isUnsafeFetchHost(host)) return null;
  return url;
}

export function parseWebhookFields(
  raw: unknown,
): { ok: true; fields: WebhookFields } | { ok: false; error: string } {
  if (raw == null) return { ok: true, fields: emptyWebhookFields() };
  if (typeof raw !== "object" || Array.isArray(raw))
    return { ok: false, error: "Webhooks must be an object of https URLs" };
  const record = raw as Record<string, unknown>;
  const fields = emptyWebhookFields();
  const keys = [
    "all",
    "mobile",
    "tablet",
    "desktop",
    "agent",
    "conversion",
    "subscription",
  ] as const;
  for (const key of keys) {
    const value = record[key];
    if (value == null || value === "") continue;
    const url = webhookUrlOk(value);
    if (!url)
      return {
        ok: false,
        error: `The ${key} webhook must be an https URL`,
      };
    fields[key] = url;
  }
  return { ok: true, fields };
}

export function webhookRows(fields: WebhookFields): WebhookRow[] {
  const rows: WebhookRow[] = [];
  if (fields.all) rows.push({ event: "click", device: null, url: fields.all });
  for (const device of ["mobile", "tablet", "desktop", "agent"] as const) {
    const url = fields[device];
    if (url) rows.push({ event: "click", device, url });
  }
  if (fields.conversion) rows.push({ event: "conversion", device: null, url: fields.conversion });
  if (fields.subscription)
    rows.push({
      event: "subscription",
      device: null,
      url: fields.subscription,
    });
  return rows;
}

export function fieldsFromRows(
  rows: Array<{ event: string; device: string | null; url: string }>,
): WebhookFields {
  const fields = emptyWebhookFields();
  for (const row of rows) {
    if (row.event === "conversion") fields.conversion = row.url;
    else if (row.event === "subscription") fields.subscription = row.url;
    else if (row.device === "mobile") fields.mobile = row.url;
    else if (row.device === "tablet") fields.tablet = row.url;
    else if (row.device === "desktop") fields.desktop = row.url;
    else if (row.device === "agent") fields.agent = row.url;
    else fields.all = row.url;
  }
  return fields;
}

export function clientIp(forwardedFor: string | null): string | null {
  const first = forwardedFor?.split(",")[0]?.trim() ?? "";
  if (!first || first.length > 80) return null;
  return first;
}

export function webhookTargets(
  rows: WebhookRow[],
  event: WebhookEvent,
  device: string | null,
): string[] {
  return rows
    .filter((row) => {
      if (row.event !== event) return false;
      if (event === "conversion" || event === "subscription") return true;
      return row.device == null || row.device === device;
    })
    .map((row) => row.url);
}

export async function postWebhook(url: string, payload: LinkWebhookPayload): Promise<void> {
  const safe = webhookUrlOk(url);
  if (!safe) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    await fetch(safe, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "manual",
      signal: controller.signal,
    });
  } catch {
    /* The visitor redirect does not wait on the receiver. */
  } finally {
    clearTimeout(timer);
  }
}

export async function deliverWebhooks(
  rows: WebhookRow[],
  payload: LinkWebhookPayload,
): Promise<void> {
  const urls = webhookTargets(rows, payload.event, payload.device);
  await Promise.all(urls.map((url) => postWebhook(url, payload)));
}

export function visitUnitOk(unit: unknown): unit is ExpireUnit {
  return unit === "hours" || unit === "days" || unit === "weeks" || unit === "months";
}
