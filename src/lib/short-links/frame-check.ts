import { framingFromHeaders, isUnsafeFetchHost } from "@/lib/short-links/rules";

export type FrameCheckResult =
  { status: "allowed" } | { status: "blocked" } | { status: "unknown" } | { status: "refused" };

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

async function readHeaders(url: string, hops: number): Promise<FrameCheckResult> {
  const host = hostOf(url);
  if (!host || isUnsafeFetchHost(host)) return { status: "refused" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: { "User-Agent": "fRedirectLinkCheck/1.0" },
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location || hops >= 3) return { status: "unknown" };
      const next = new URL(location, url).toString();
      return readHeaders(next, hops + 1);
    }
    return { status: framingFromHeaders(res.headers) };
  } catch {
    return { status: "unknown" };
  } finally {
    clearTimeout(timer);
  }
}

export function checkFraming(url: string): Promise<FrameCheckResult> {
  return readHeaders(url, 0);
}
