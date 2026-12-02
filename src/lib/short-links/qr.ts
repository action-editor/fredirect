import { FREDIRECT_POSTBACK_ORIGIN as QR_ORIGIN } from "@/lib/sites/fredirect-host";

/** Address encoded in the code. Visits with src=qr are counted as QR scans. */
export function qrTarget(publicUrl: string): string {
  const url = new URL(publicUrl);
  url.searchParams.set("src", "qr");
  return url.toString();
}

/** Public PNG of that code. Safe to fetch from a video editor or a social post. */
export function qrImageUrl(linkId: string): string {
  return `${QR_ORIGIN}/api/v1/qr/${encodeURIComponent(linkId)}`;
}
