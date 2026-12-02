import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const AUTH_URL = "https://dash.cloudflare.com/oauth2/auth";
const TOKEN_URL = "https://dash.cloudflare.com/oauth2/token";
const REVOKE_URL = "https://dash.cloudflare.com/oauth2/revoke";

/** Zone list, DNS edit and Single Redirects (to forward a domain). offline_access keeps a refresh token. */
export const CLOUDFLARE_OAUTH_SCOPES = [
  "zone.read",
  "dns.write",
  "dynamic-redirect.write",
  "offline_access",
];

const SECRET_VERSION = "v1";

export function cloudflareConfigured(): boolean {
  return Boolean(cloudflareClient());
}

function cloudflareClient(): { id: string; secret: string } | null {
  const id = process.env.CLOUDFLARE_OAUTH_CLIENT_ID?.trim();
  const secret = process.env.CLOUDFLARE_OAUTH_CLIENT_SECRET?.trim();
  if (!id || !secret) return null;
  return { id, secret };
}

function tokenKey(): Buffer | null {
  const raw = process.env.SESSION_SECRET?.trim();
  if (!raw) return null;
  return createHash("sha256").update(`cloudflare-oauth:${raw}`).digest();
}

export function encryptCloudflareSecret(plain: string): string {
  const key = tokenKey();
  if (!key) throw new Error("SESSION_SECRET is required");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${SECRET_VERSION}.${Buffer.concat([iv, tag, ciphertext]).toString("base64url")}`;
}

export function decryptCloudflareSecret(stored: string): string {
  const key = tokenKey();
  if (!key) throw new Error("SESSION_SECRET is required");
  const [version, payload] = stored.split(".");
  if (version !== SECRET_VERSION || !payload) {
    throw new Error("Unrecognized Cloudflare credential");
  }
  const buf = Buffer.from(payload, "base64url");
  if (buf.length < 12 + 16 + 1) throw new Error("Cloudflare credential is truncated");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const ciphertext = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

export function cloudflareRedirectUri(origin: string): string | null {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const local = host === "localhost" || host === "127.0.0.1";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return null;
  return `${url.origin}/api/auth/cloudflare/callback`;
}

export function cloudflareCodeVerifier(): {
  verifier: string;
  challenge: string;
} {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function cloudflareAuthorizeUrl(input: {
  redirectUri: string;
  state: string;
  challenge: string;
}): string {
  const client = cloudflareClient();
  if (!client) throw new Error("Cloudflare OAuth is not configured");
  const url = new URL(AUTH_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", client.id);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("scope", CLOUDFLARE_OAUTH_SCOPES.join(" "));
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge", input.challenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export type CloudflareTokenSet = {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string | null;
  scope: string | null;
};

function expiresAtFrom(expiresIn: unknown): string | null {
  const seconds = Number(expiresIn);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return new Date(Date.now() + seconds * 1000).toISOString();
}

async function tokenRequest(
  fields: Record<string, string>,
): Promise<{ ok: true; token: CloudflareTokenSet } | { ok: false; error: string }> {
  const client = cloudflareClient();
  if (!client) return { ok: false, error: "Cloudflare OAuth is not configured" };
  const post = async (body: URLSearchParams, basic: boolean) =>
    fetch(TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        ...(basic
          ? {
              Authorization: `Basic ${Buffer.from(`${client.id}:${client.secret}`).toString("base64")}`,
            }
          : {}),
      },
      body,
    });
  const posted = new URLSearchParams({
    ...fields,
    client_id: client.id,
    client_secret: client.secret,
  });
  let res = await post(posted, false);
  if (res.status === 401 || res.status === 400) {
    const preview = await res.text();
    if (!/invalid_client|unauthorized/i.test(preview)) {
      return {
        ok: false,
        error: preview.slice(0, 300) || "Cloudflare rejected the login",
      };
    }
    res = await post(new URLSearchParams(fields), true);
  }
  const body = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error_description?: string;
    error?: string;
  };
  if (!res.ok || !body.access_token) {
    return {
      ok: false,
      error: body.error_description || body.error || "Cloudflare rejected the login",
    };
  }
  return {
    ok: true,
    token: {
      accessToken: body.access_token,
      refreshToken: body.refresh_token?.trim() || null,
      expiresAt: expiresAtFrom(body.expires_in),
      scope: body.scope?.trim() || null,
    },
  };
}

export function exchangeCloudflareCode(input: {
  code: string;
  redirectUri: string;
  codeVerifier: string;
}) {
  return tokenRequest({
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: input.redirectUri,
    code_verifier: input.codeVerifier,
  });
}

export function refreshCloudflareToken(refreshToken: string) {
  return tokenRequest({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
}

export async function revokeCloudflareToken(token: string): Promise<void> {
  const client = cloudflareClient();
  if (!client || !token) return;
  const body = new URLSearchParams({
    token,
    client_id: client.id,
    client_secret: client.secret,
  });
  await fetch(REVOKE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  }).catch(() => undefined);
}
