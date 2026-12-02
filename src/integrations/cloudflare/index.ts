/**
 * Cloudflare's public surface: what core's custom short-link domains use to find a hostname's
 * zone and forward it to fRedirect (a redirect rule) in a connected Cloudflare account. The OAuth sign-in and
 * connection routes are in ./routes/. Without Cloudflare, a custom domain is still added and the redirect
 * is shown for the person to set up by hand.
 */
export { type CloudflareZone, findCloudflareZone, listCloudflareZones } from "./dns";
export {
  cloudflareTokenForConnection,
  connectionTokens,
  forwardLinkDomainForConnection,
  unforwardLinkDomainForConnection,
} from "./store";
