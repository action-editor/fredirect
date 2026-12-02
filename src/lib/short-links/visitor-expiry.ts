import { verifyState } from "@/lib/auth/signing";
import { STANDALONE_FONT } from "@/lib/theme/standalone-page";
import { type ExpireUnit, expiresAtFromSpan } from "@/lib/short-links/expiry";

export function visitStorageKey(linkId: string): string {
  return `ec_slv_${linkId}`;
}

export function visitDeviceStorageKey(linkId: string, device: string): string {
  return `ec_slvd_${linkId}_${device}`;
}

export function readVisitStamp(
  token: string | null | undefined,
  linkId: string,
  now: number,
  device?: string | null,
): { first: number } | null {
  const payload = verifyState<{
    linkId?: string;
    first?: number;
    device?: string;
  }>(token);
  if (!payload || payload.linkId !== linkId) return null;
  const stamped = typeof payload.device === "string" ? payload.device : "";
  if ((device ?? "") !== stamped) return null;
  if (typeof payload.first !== "number" || !Number.isFinite(payload.first)) return null;
  if (payload.first > now + 120_000) return null;
  const oldest = now - 100 * 365 * 24 * 60 * 60 * 1000;
  if (payload.first < oldest) return null;
  return { first: payload.first };
}

/** True once this visitor's own window, counted from their first open, has ended. */
export function visitorWindowEnded(
  first: number,
  now: number,
  amount: number,
  unit: ExpireUnit,
): boolean {
  const end = expiresAtFromSpan(first, amount, unit);
  if (!end) return false;
  return Date.parse(end) <= now;
}

export function visitorCookieMaxAge(end: number, now: number): number {
  const seconds = Math.ceil((end - now) / 1000) + 7 * 24 * 60 * 60;
  return Math.min(400 * 24 * 60 * 60, Math.max(60 * 60, seconds));
}

export type VisitSlot = { storageKey: string; param: string };
export type VisitMemory = { storageKey: string; token: string };

export function visitorProbeHtml(input: string | VisitSlot[]): string {
  const slots: VisitSlot[] =
    typeof input === "string" ? [{ storageKey: input, param: "ec_visit" }] : input;
  const spec = JSON.stringify(slots);
  return `<!doctype html><html><head><meta charset="utf-8"><title></title></head><body><script>
var slots = ${spec};
var url = new URL(location.href);
for (var i = 0; i < slots.length; i++) {
  var stored = "";
  try { stored = localStorage.getItem(slots[i].storageKey) || sessionStorage.getItem(slots[i].storageKey) || ""; } catch (e) {}
  url.searchParams.set(slots[i].param, stored || "new");
}
location.replace(url.toString());
</script></body></html>`;
}

export function visitorMemoryScript(storageKey: string | VisitMemory[], token?: string): string {
  const pairs: VisitMemory[] =
    typeof storageKey === "string" ? [{ storageKey, token: token ?? "" }] : storageKey;
  const spec = JSON.stringify(pairs);
  return `<script>try{var pairs=${spec};for(var i=0;i<pairs.length;i++){localStorage.setItem(pairs[i].storageKey,pairs[i].token);sessionStorage.setItem(pairs[i].storageKey,pairs[i].token);}}catch(e){}</script>`;
}

export function visitorContinueHtml(
  pairs: VisitMemory[],
  nextUrl: string | null,
  expiredMessage: string | null,
): string {
  const spec = JSON.stringify(pairs);
  const next = JSON.stringify(nextUrl);
  const message = expiredMessage
    ? `<p style="font-family:${STANDALONE_FONT}">${expiredMessage.replace(/[<>&]/g, "")}</p>`
    : "";
  return `<!doctype html><html><head><meta charset="utf-8"><title></title></head><body>${message}<script>
var pairs = ${spec};
var next = ${next};
try {
  for (var i = 0; i < pairs.length; i++) {
    localStorage.setItem(pairs[i].storageKey, pairs[i].token);
    sessionStorage.setItem(pairs[i].storageKey, pairs[i].token);
  }
} catch (e) {}
if (next) location.replace(next);
</script></body></html>`;
}
