import { mergeDestinationUrl } from "@/lib/short-links/rules";

const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_channel",
  "utm_campaign",
  "utm_term",
  "utm_content",
] as const;

/** The ad tags on this visit. Our own link id is not written into these. */
export function utmFromSearch(params: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of UTM_KEYS) {
    const value = params.get(key)?.trim();
    if (value) out[key] = value.slice(0, 500);
  }
  return out;
}

/** Copy the visit's utm tags onto a subscribe page. Existing tags stay when the visit has none. */
export function withIncomingUtm(url: string, params: URLSearchParams): string {
  const utm = utmFromSearch(params);
  if (Object.keys(utm).length === 0) return url;
  return mergeDestinationUrl(url, new URLSearchParams(utm));
}

export function linkTags(linkId: string): [string, string] {
  return ["fredirect", `fredirect-${linkId}`];
}
