import { withIncomingUtm } from "@/lib/short-links/attribution";
import { DEFAULT_PAGE_THEME, type PageTheme, pageChrome } from "@/lib/short-links/page-theme";
import { STANDALONE_DARK, STANDALONE_FONT } from "@/lib/theme/standalone-page";
import { cleanHttpUrl, isUnsafeFetchHost } from "@/lib/short-links/rules";

export type OptInMode = "off" | "form" | "embed";
export type OptInProvider = "highlevel" | "beehiiv";

export type OptInConfig = {
  mode: OptInMode;
  provider: OptInProvider | null;
  targetId: string | null;
  fields: string[];
  embedUrl: string | null;
  sparkloopId: string | null;
  sparkloopUrl: string | null;
};

const STANDARD = new Set(["email", "first_name", "last_name", "phone"]);

export function emptyOptIn(): OptInConfig {
  return {
    mode: "off",
    provider: null,
    targetId: null,
    fields: [],
    embedUrl: null,
    sparkloopId: null,
    sparkloopUrl: null,
  };
}

const SPARKLOOP_ID = /^[A-Za-z0-9_-]{8,80}$/;
const SPARKLOOP_SKIP = new Set(["widget", "widget.js", "settings", "static", "v2", "script"]);

/** Pull the account id out of a pasted snippet. The snippet itself is not kept. */
export function sparkloopIdFromPaste(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (!text || text.length > 8000) return null;
  const quoted = text.match(/sparkloop\s*\(\s*['"]([A-Za-z0-9_-]{8,80})['"]\s*\)/i);
  if (quoted?.[1] && SPARKLOOP_ID.test(quoted[1])) return quoted[1];
  const attr = text.match(
    /data-(?:sparkloop|publication|site)[-a-z]*id\s*=\s*['"]([A-Za-z0-9_-]{8,80})['"]/i,
  );
  if (attr?.[1] && SPARKLOOP_ID.test(attr[1])) return attr[1];
  for (const found of text.matchAll(
    /https:\/\/(?:[\w-]+\.)?sparkloop\.app\/([A-Za-z0-9_.-]{8,80})/gi,
  )) {
    const part = found[1]?.replace(/\.js$/i, "") ?? "";
    if (SPARKLOOP_ID.test(part) && !SPARKLOOP_SKIP.has(part.toLowerCase())) return part;
  }
  if (SPARKLOOP_ID.test(text)) return text;
  return null;
}

/** The only SparkLoop code placed on the page. The id is the saved account value. */
export function sparkloopPageScript(id: string): string {
  if (!SPARKLOOP_ID.test(id)) return "";
  const safe = JSON.stringify(id);
  return `<script>(function(w,d,i){w.sparkloop=w.sparkloop||function(){(w.sparkloop.q=w.sparkloop.q||[]).push(arguments)};var s=d.createElement("script");s.async=1;s.src="https://js.sparkloop.app/widget.js";(d.head||d.documentElement).appendChild(s);w.sparkloop(i)})(window,document,${safe});</script>`;
}

/** Puts the visit's own utm tags on a beehiiv page. Does not replace them with ours. */
export function beehiivEmbedUrl(embedUrl: string, incoming: URLSearchParams): string {
  return withIncomingUtm(embedUrl, incoming);
}

export function sparkloopNextUrl(base: string, email: string): string {
  const url = new URL(base);
  const hasEmail = [...url.searchParams.keys()].some((key) => /email/i.test(key));
  if (!hasEmail) url.searchParams.set("email", email);
  return url.toString();
}

export function parseOptIn(
  raw: unknown,
): { ok: true; value: OptInConfig } | { ok: false; error: string } {
  if (raw == null) return { ok: true, value: emptyOptIn() };
  if (typeof raw !== "object") return { ok: false, error: "Opt-in settings are not valid" };
  const record = raw as Record<string, unknown>;
  const mode = record.mode;
  const pasted = record.sparkloopScript ?? record.sparkloop_script;
  const direct = record.sparkloopId ?? record.sparkloop_id;
  const sparkloopId = sparkloopIdFromPaste(direct) ?? sparkloopIdFromPaste(pasted);
  if ((pasted || direct) && !sparkloopId)
    return {
      ok: false,
      error: "Paste the SparkLoop script from Settings → Script. Only the account id is saved.",
    };
  const sparkRaw = record.sparkloopUrl ?? record.sparkloop_url;
  let sparkloopUrl: string | null = null;
  if (typeof sparkRaw === "string" && sparkRaw.trim()) {
    sparkloopUrl = cleanHttpUrl(sparkRaw);
    if (!sparkloopUrl || !sparkloopUrl.startsWith("https://"))
      return {
        ok: false,
        error: "The SparkLoop page must be an https:// address",
      };
    try {
      if (isUnsafeFetchHost(new URL(sparkloopUrl).hostname))
        return { ok: false, error: "That SparkLoop page cannot be opened" };
    } catch {
      return { ok: false, error: "That SparkLoop page cannot be opened" };
    }
  }
  const withSpark = (value: OptInConfig): OptInConfig => ({
    ...value,
    sparkloopId,
    sparkloopUrl,
  });
  if (mode == null || mode === "off") return { ok: true, value: emptyOptIn() };
  if (mode !== "form" && mode !== "embed")
    return { ok: false, error: "Opt-in must collect fields or show a page" };
  const provider = record.provider;
  if (provider != null && provider !== "highlevel" && provider !== "beehiiv")
    return { ok: false, error: "Opt-in goes to HighLevel or beehiiv" };
  if (mode === "embed") {
    const embedUrl = cleanHttpUrl(record.embedUrl ?? record.embed_url);
    if (!embedUrl || !embedUrl.startsWith("https://"))
      return {
        ok: false,
        error: "The subscribe page must be an https:// address",
      };
    let host = "";
    try {
      host = new URL(embedUrl).hostname;
    } catch {
      host = "";
    }
    if (!host || isUnsafeFetchHost(host))
      return { ok: false, error: "That subscribe page cannot be shown" };
    const embedTarget =
      typeof record.targetId === "string"
        ? record.targetId.trim()
        : typeof record.target_id === "string"
          ? record.target_id.trim()
          : "";
    return {
      ok: true,
      value: withSpark({
        mode: "embed",
        provider: provider ?? null,
        targetId: /^[A-Za-z0-9_-]{1,80}$/.test(embedTarget) ? embedTarget : null,
        fields: [],
        embedUrl,
        sparkloopId: null,
        sparkloopUrl: null,
      }),
    };
  }
  if (provider !== "highlevel" && provider !== "beehiiv")
    return { ok: false, error: "Choose HighLevel or beehiiv for the signup" };
  const targetId =
    typeof record.targetId === "string"
      ? record.targetId.trim()
      : typeof record.target_id === "string"
        ? record.target_id.trim()
        : "";
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(targetId))
    return { ok: false, error: "Choose a publication or sub-account" };
  const fields = new Set<string>(["email"]);
  const listed = Array.isArray(record.fields) ? record.fields : [];
  for (const field of listed) {
    if (typeof field !== "string") continue;
    const token = field.trim();
    if (STANDARD.has(token) || /^cf:[A-Za-z0-9_ .:/-]{1,80}$/.test(token)) fields.add(token);
    if (fields.size > 24) return { ok: false, error: "Choose 24 fields or fewer" };
  }
  return {
    ok: true,
    value: withSpark({
      mode: "form",
      provider,
      targetId,
      fields: [...fields],
      embedUrl: null,
      sparkloopId: null,
      sparkloopUrl: null,
    }),
  };
}

export function optInFromRow(row: {
  opt_in_mode?: string | null;
  opt_in_provider?: string | null;
  opt_in_target_id?: string | null;
  opt_in_fields?: string[] | null;
  opt_in_embed_url?: string | null;
  opt_in_sparkloop_script?: string | null;
  opt_in_sparkloop_id?: string | null;
  opt_in_sparkloop_url?: string | null;
}): OptInConfig {
  const parsed = parseOptIn({
    mode: row.opt_in_mode,
    provider: row.opt_in_provider,
    targetId: row.opt_in_target_id,
    fields: row.opt_in_fields ?? [],
    embedUrl: row.opt_in_embed_url,
    sparkloopId: row.opt_in_sparkloop_id ?? row.opt_in_sparkloop_script,
    sparkloopUrl: row.opt_in_sparkloop_url,
  });
  return parsed.ok ? parsed.value : emptyOptIn();
}

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function js(value: string): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

const FIELD_LABEL: Record<string, string> = {
  email: "Email",
  first_name: "First name",
  last_name: "Last name",
  phone: "Phone",
};

export function optInFormPage(input: {
  action: string;
  fields: string[];
  customLabels: Record<string, string>;
  script?: string | null;
  error?: string;
  /** Keep a blank tab on submit so the offer can open only after the signup is accepted. */
  holdOffer?: boolean;
  theme?: PageTheme | null;
}): string {
  const chrome = pageChrome(input.theme ?? null);
  const headingSize = input.theme ? chrome.headingSize : "1.15rem";
  const fields = input.fields.includes("email") ? input.fields : ["email", ...input.fields];
  const inputs = fields
    .map((field) => {
      const custom = field.startsWith("cf:") ? (input.customLabels[field] ?? field.slice(3)) : null;
      const label = custom ?? FIELD_LABEL[field] ?? field;
      const type = field === "email" ? "email" : "text";
      const required = field === "email" ? " required" : "";
      return `<label>${esc(label)}<input name="${esc(field)}" type="${type}"${required} maxlength="200" autocomplete="${field === "email" ? "email" : "on"}" style="display:block;width:100%;margin-top:.25rem;padding:.6rem;border-radius:.5rem;border:1px solid ${chrome.formBorder};background:${chrome.card};color:${chrome.text};font-family:inherit;font-size:1rem"></label>`;
    })
    .join("");
  const error = input.error
    ? `<p style="color:${STANDALONE_DARK.danger};margin:0">${esc(input.error)}</p>`
    : "";
  const hold = input.holdOffer
    ? `<script>document.getElementById("ec-optin").addEventListener("submit",function(){if(!this.checkValidity())return;try{sessionStorage.setItem("ec-offer","1")}catch(e){}window.open("about:blank","ec-offer")});</script>`
    : "";
  const cancel = input.error
    ? `<script>try{if(sessionStorage.getItem("ec-offer")==="1"){sessionStorage.removeItem("ec-offer");var w=window.open("","ec-offer");if(w)w.close()}}catch(e){}</script>`
    : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Continue</title>${chrome.fontTag}${input.script ?? ""}</head><body style="font-family:${chrome.bodyFont};font-size:${chrome.bodySize};margin:0;min-height:100vh;display:grid;place-items:center;background:${chrome.background};color:${chrome.text}"><form id="ec-optin" method="post" action="${esc(input.action)}" style="display:flex;flex-direction:column;gap:.75rem;width:min(100%,22rem);padding:1rem"><h1 style="font-family:${chrome.headingFont};font-size:${headingSize};margin:0">Continue</h1><p style="margin:0;color:${chrome.intro}">Enter your details to continue.</p>${error}<input type="hidden" name="opt_in" value="1">${inputs}<button type="submit" style="padding:.6rem;border:0;border-radius:.5rem;background:${chrome.button};color:${chrome.buttonText};font-family:inherit;font-size:1rem">Continue</button></form>${hold}${cancel}</body></html>`;
}

export function optInEmbedPage(
  embedUrl: string,
  destination: string,
  script?: string | null,
): string {
  const offer = js(destination);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Continue</title>${script ?? ""}</head><body style="font-family:${STANDALONE_FONT};margin:0;min-height:100vh;background:${DEFAULT_PAGE_THEME.background};color:${DEFAULT_PAGE_THEME.text}"><div style="display:flex;justify-content:space-between;gap:1rem;align-items:center;padding:.75rem 1rem"><p style="margin:0">Subscribe below. The offer opens after you subscribe, and this tab follows the thank-you page set in beehiiv or SparkLoop.</p><a id="ec-offer" hidden href="${esc(destination)}" target="_blank" rel="noopener noreferrer" style="color:${DEFAULT_PAGE_THEME.buttonText};background:${DEFAULT_PAGE_THEME.button};padding:.5rem .75rem;border-radius:.5rem;text-decoration:none">Open the offer</a></div><iframe id="ec-subscribe" src="${esc(embedUrl)}" title="Subscribe" style="border:0;width:100%;height:calc(100vh - 3.5rem);background:#fff" sandbox="allow-forms allow-scripts allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-top-navigation-by-user-activation"></iframe><script>(function(){var sent=false;var frame=document.getElementById("ec-subscribe");var fallback=document.getElementById("ec-offer");function offer(){if(sent)return;sent=true;var opened=window.open(${offer},"_blank","noopener");if(!opened&&fallback)fallback.hidden=false}window.addEventListener("message",function(event){var host="";try{host=new URL(event.origin).hostname}catch(e){return}if(host!=="beehiiv.com"&&host.slice(-12)!==".beehiiv.com")return;var data=event.data||{};if(data.type==="beehiiv:success-toast")offer()});var loads=0;if(frame)frame.addEventListener("load",function(){loads+=1;if(loads>1)offer()})})();</script></body></html>`;
}

/** Opens the offer in a new tab and sends this tab through SparkLoop. */
export function sparkloopContinuePage(input: {
  script: string | null;
  nextUrl: string | null;
  destination: string;
  email: string;
  theme?: PageTheme | null;
}): string {
  const chrome = pageChrome(input.theme ?? null);
  const follow = input.nextUrl
    ? `location.replace(${js(input.nextUrl)});`
    : `setTimeout(function(){ if (window.SL && SL.trackSubscriber) SL.trackSubscriber(${js(input.email)}); }, 400);`;
  const offerStyle = input.theme
    ? `display:inline-block;padding:.6rem 1rem;border-radius:.5rem;background:${chrome.button};color:${chrome.buttonText};text-decoration:none`
    : `color:inherit`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Continue</title>${chrome.fontTag}${input.script ?? ""}</head><body style="font-family:${chrome.bodyFont};font-size:${chrome.bodySize};margin:0;min-height:100vh;display:grid;place-items:center;background:${chrome.background};color:${chrome.text}"><main style="max-width:28rem;padding:2rem;text-align:center"><h1 style="font-family:${chrome.headingFont};font-size:${chrome.headingSize}">You are on the list</h1><p style="color:${chrome.intro}">Newsletter recommendations open here. The offer opened in a new tab.</p><p><a href="${esc(input.destination)}" target="_blank" rel="noopener noreferrer" style="${offerStyle}">Open the offer</a></p></main><script>try{sessionStorage.removeItem("ec-offer")}catch(e){}window.open(${js(input.destination)},"ec-offer");${follow}</script></body></html>`;
}
