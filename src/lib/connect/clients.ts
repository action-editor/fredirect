/**
 * Apps that may ask a person to connect their f(Redirect) account (the /connect page).
 *
 * Read from the CONNECT_CLIENTS secret, a JSON object keyed by client id:
 *
 *   {"actioneditor": {"name": "Action Editor", "secret": "…",
 *                     "redirectUris": ["https://actioneditor.com/api/fredirect/callback"]}}
 *
 * A return address must match one listed exactly (query string aside). With the secret unset no
 * app can connect. Server only.
 */
import { createHash, timingSafeEqual } from "node:crypto";

export interface ConnectClient {
  id: string;
  name: string;
  secret: string;
  redirectUris: string[];
}

export function parseConnectClients(raw: string | undefined): Map<string, ConnectClient> {
  const clients = new Map<string, ConnectClient>();
  if (!raw?.trim()) return clients;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return clients;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return clients;
  for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!/^[a-z0-9][a-z0-9_-]{0,40}$/.test(id) || !value || typeof value !== "object") continue;
    const v = value as Record<string, unknown>;
    const name = typeof v.name === "string" ? v.name.trim().slice(0, 60) : "";
    const secret = typeof v.secret === "string" ? v.secret : "";
    const redirectUris = Array.isArray(v.redirectUris)
      ? v.redirectUris.filter((u): u is string => typeof u === "string" && isHttpsOrLocal(u))
      : [];
    // A short secret is as good as none.
    if (!name || secret.length < 24 || redirectUris.length === 0) continue;
    clients.set(id, { id, name, secret, redirectUris });
  }
  return clients;
}

function isHttpsOrLocal(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol === "https:") return true;
    return (
      url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1")
    );
  } catch {
    return false;
  }
}

export function getConnectClient(
  id: string | null | undefined,
  raw: string | undefined = process.env.CONNECT_CLIENTS,
): ConnectClient | null {
  if (!id) return null;
  return parseConnectClients(raw).get(id) ?? null;
}

/** The return address with its query string removed, when the client lists it; else null. */
export function allowedRedirect(
  client: ConnectClient,
  redirectUri: string | null | undefined,
): string | null {
  if (!redirectUri) return null;
  let url: URL;
  try {
    url = new URL(redirectUri);
  } catch {
    return null;
  }
  url.search = "";
  url.hash = "";
  const bare = url.toString();
  return client.redirectUris.includes(bare) ? bare : null;
}

export function secretMatches(client: ConnectClient, given: unknown): boolean {
  if (typeof given !== "string" || !given) return false;
  const a = createHash("sha256").update(client.secret).digest();
  const b = createHash("sha256").update(given).digest();
  return timingSafeEqual(a, b);
}

/** The return address with these parameters added. */
export function withParams(redirectUri: string, params: Record<string, string>): string {
  const url = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
  return url.toString();
}

/** The longest state an app may send back to itself: a signed token, not just a random id. */
export const MAX_STATE_LENGTH = 1000;
