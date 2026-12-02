/**
 * Cloudflare's public surface: what core's custom short-link domains use to find a hostname's
 * zone and publish its redirect records in a connected Cloudflare account. The OAuth sign-in and
 * connection routes are in ./routes/. Without Cloudflare, a custom domain is still added and its
 * records are shown for the person to enter by hand.
 */
export { type CloudflareZone, findCloudflareZone, listCloudflareZones } from "./dns";
export { cloudflareTokenForConnection, connectionTokens, publishLinkDnsForConnection } from "./store";
