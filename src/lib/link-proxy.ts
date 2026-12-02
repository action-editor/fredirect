import { timingSafeEqual } from "node:crypto";

/**
 * Requests from the link Worker (workers/link-proxy). It serves
 * *.fredirect.com and forwarded domains, fetching this app with:
 *   x-fr-host     the link domain the visitor asked for
 *   x-fr-ip       the visitor's address
 *   x-fr-country  the visitor's country (Cloudflare's guess)
 *   x-fr-proxy    LINK_PROXY_SECRET, so nobody else can claim to be the Worker
 * A trusted request is rewritten to look as if it came to that domain
 * directly; any other request has these headers removed.
 */

const HEADERS = ["x-fr-host", "x-fr-ip", "x-fr-country", "x-fr-proxy"];

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Pure apart from reading LINK_PROXY_SECRET. */
export function fromLinkProxy(request: Request): Request {
  if (!HEADERS.some((name) => request.headers.has(name))) return request;
  const headers = new Headers(request.headers);
  for (const name of HEADERS) headers.delete(name);
  const secret = process.env.LINK_PROXY_SECRET?.trim();
  const host = request.headers.get("x-fr-host")?.trim().toLowerCase() ?? "";
  const trusted =
    Boolean(secret) &&
    sameSecret(request.headers.get("x-fr-proxy") ?? "", secret ?? "") &&
    /^[a-z0-9.-]+$/.test(host);
  const init: RequestInit & { duplex?: "half" } = {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
    redirect: request.redirect,
  };
  if (init.body) init.duplex = "half";
  if (!trusted) return new Request(request.url, init);
  const url = new URL(request.url);
  url.protocol = "https:";
  url.host = host;
  headers.set("host", host);
  headers.set("x-forwarded-host", host);
  headers.set("x-forwarded-proto", "https");
  const ip = request.headers.get("x-fr-ip")?.trim();
  if (ip) {
    headers.set("cf-connecting-ip", ip);
    headers.set("x-forwarded-for", ip);
  }
  const country = request.headers.get("x-fr-country")?.trim();
  if (country) headers.set("cf-ipcountry", country);
  return new Request(url, init);
}
