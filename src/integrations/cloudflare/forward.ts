import { forwardTarget } from "@/lib/short-links/link-hosting";
import { findCloudflareZone } from "./dns";

/**
 * Forwarding a domain in the user's own Cloudflare zone to fRedirect: a
 * proxied placeholder record so Cloudflare answers for the name (and issues
 * its certificate), plus one Single Redirect rule that sends every path to
 * fwd.fredirect.com/<hostname>/<path>, keeping the query string. Needs the
 * connection's `dns.write` and `dynamic-redirect.write` scopes.
 */

const API = "https://api.cloudflare.com/client/v4";
const PHASE = "http_request_dynamic_redirect";
/** Cloudflare's documented placeholder address for a name that only redirects. */
const PLACEHOLDER = "100::";
const COMMENT = "fRedirect link forwarding";

type CfBody<T = unknown> = {
  success?: boolean;
  errors?: Array<{ code?: number; message?: string }>;
  result?: T;
};

async function cf<T>(
  token: string,
  path: string,
  init?: { method?: string; body?: unknown },
): Promise<{ ok: boolean; status: number; body: CfBody<T> }> {
  const res = await fetch(`${API}${path}`, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const body = (await res.json().catch(() => ({}))) as CfBody<T>;
  return { ok: res.ok && body.success !== false, status: res.status, body };
}

function message(body: CfBody, fallback: string): string {
  return (
    (body.errors ?? [])
      .map((e) => e.message?.trim())
      .filter(Boolean)
      .join("; ") || fallback
  );
}

/** Pure: the rule's ref, so the app finds and replaces only its own rule. */
export function forwardRuleRef(hostname: string): string {
  return `fredirect_${hostname.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
}

/** Pure: the Single Redirect rule for one hostname. */
export function forwardRule(hostname: string) {
  const host = hostname.toLowerCase();
  return {
    ref: forwardRuleRef(host),
    description: `fRedirect: ${host} short links`,
    expression: `(http.host eq "${host}")`,
    action: "redirect",
    action_parameters: {
      from_value: {
        status_code: 302,
        target_url: { expression: `concat("${forwardTarget(host)}", http.request.uri.path)` },
        preserve_query_string: true,
      },
    },
    enabled: true,
  };
}

type DnsRow = {
  id: string;
  type: string;
  content: string;
  proxied?: boolean;
  comment?: string | null;
};
type Rule = { id: string; ref?: string };
type Ruleset = { id: string; rules?: Rule[] };

/** Pure: what to do with the name's existing records. */
export function placeholderChange(rows: DnsRow[]): "create" | "keep" | "proxy" | "taken" {
  const routed = rows.filter((row) => ["A", "AAAA", "CNAME"].includes(row.type));
  if (routed.length === 0) return "create";
  const ours =
    routed.length === 1 && routed[0].type === "AAAA" && routed[0].content === PLACEHOLDER;
  if (!ours) return "taken";
  return routed[0].proxied ? "keep" : "proxy";
}

export type ForwardResult = { published: boolean; error?: string; written: number };

export async function forwardDomain(token: string, hostname: string): Promise<ForwardResult> {
  const host = hostname.toLowerCase();
  const found = await findCloudflareZone(token, host);
  if (!found.zone)
    return {
      published: false,
      error: found.error ?? `Cloudflare has no zone for ${host}`,
      written: 0,
    };
  const zoneId = found.zone.id;
  let written = 0;

  const listed = await cf<DnsRow[]>(
    token,
    `/zones/${zoneId}/dns_records?name=${encodeURIComponent(host)}`,
  );
  if (!listed.ok)
    return {
      published: false,
      error: message(listed.body, `Could not read DNS for ${host}`),
      written,
    };
  const rows = Array.isArray(listed.body.result) ? listed.body.result : [];
  const change = placeholderChange(rows);
  if (change === "taken")
    return {
      published: false,
      error: `${host} already points somewhere in Cloudflare. Use a name that is not in use, or remove its records first.`,
      written,
    };
  if (change !== "keep") {
    const record = {
      type: "AAAA",
      name: host,
      content: PLACEHOLDER,
      proxied: true,
      ttl: 1,
      comment: COMMENT,
    };
    const existing = rows.find((row) => row.type === "AAAA");
    const saved =
      change === "proxy" && existing
        ? await cf(token, `/zones/${zoneId}/dns_records/${existing.id}`, {
            method: "PUT",
            body: record,
          })
        : await cf(token, `/zones/${zoneId}/dns_records`, { method: "POST", body: record });
    if (!saved.ok)
      return {
        published: false,
        error: message(saved.body, `Could not create the record for ${host}`),
        written,
      };
    written++;
  }

  const rule = forwardRule(host);
  const entry = await cf<Ruleset>(token, `/zones/${zoneId}/rulesets/phases/${PHASE}/entrypoint`);
  if (entry.status === 404) {
    const made = await cf(token, `/zones/${zoneId}/rulesets/phases/${PHASE}/entrypoint`, {
      method: "PUT",
      body: { rules: [rule] },
    });
    if (!made.ok) return { published: false, error: ruleError(made.body), written };
    return { published: true, written: written + 1 };
  }
  if (!entry.ok || !entry.body.result)
    return { published: false, error: ruleError(entry.body), written };
  const ruleset = entry.body.result;
  const mine = ruleset.rules?.find((row) => row.ref === rule.ref);
  const saved = mine
    ? await cf(token, `/zones/${zoneId}/rulesets/${ruleset.id}/rules/${mine.id}`, {
        method: "PATCH",
        body: rule,
      })
    : await cf(token, `/zones/${zoneId}/rulesets/${ruleset.id}/rules`, {
        method: "POST",
        body: rule,
      });
  if (!saved.ok) return { published: false, error: ruleError(saved.body), written };
  return { published: true, written: written + 1 };
}

function ruleError(body: CfBody): string {
  const text = message(body, "Could not save the redirect rule");
  if (/auth|permission|forbidden|10000/i.test(text))
    return "Cloudflare did not allow fRedirect to edit redirect rules. Reconnect Cloudflare and allow Single Redirects.";
  return text;
}

/** Removes the app's own rule and placeholder for a hostname. Other records are left alone. */
export async function unforwardDomain(token: string, hostname: string): Promise<void> {
  const host = hostname.toLowerCase();
  const found = await findCloudflareZone(token, host).catch(() => null);
  const zoneId = found?.zone?.id;
  if (!zoneId) return;
  const entry = await cf<Ruleset>(token, `/zones/${zoneId}/rulesets/phases/${PHASE}/entrypoint`);
  const mine = entry.body.result?.rules?.find((row) => row.ref === forwardRuleRef(host));
  if (entry.ok && entry.body.result && mine)
    await cf(token, `/zones/${zoneId}/rulesets/${entry.body.result.id}/rules/${mine.id}`, {
      method: "DELETE",
    });
  const listed = await cf<DnsRow[]>(
    token,
    `/zones/${zoneId}/dns_records?name=${encodeURIComponent(host)}&type=AAAA`,
  );
  for (const row of listed.body.result ?? []) {
    if (row.content === PLACEHOLDER && row.comment === COMMENT)
      await cf(token, `/zones/${zoneId}/dns_records/${row.id}`, { method: "DELETE" });
  }
}
