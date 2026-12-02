import { cookies, headers } from "@/compat/next-headers";
import { getRequestConfig } from "@/compat/next-intl-server";
import en from "./messages/en.json";
import { DEFAULT_LOCALE, LOCALE_COOKIE, type Locale, resolveLocale } from "./locales";

/**
 * The language and messages for one request (read by src/routes/__root.tsx
 * through compat/next-intl-server.ts). There are no locale prefixes in URLs:
 * the language comes from the picker's cookie or the browser's Accept-Language.
 */

type Messages = Record<string, unknown>;

/** English underneath, so a key a language has not translated yet shows in English. */
function withEnglishFallback(base: Messages, overlay: Messages): Messages {
  const out: Messages = { ...base };
  for (const [key, value] of Object.entries(overlay)) {
    const under = base[key];
    out[key] =
      value && typeof value === "object" && under && typeof under === "object"
        ? withEnglishFallback(under as Messages, value as Messages)
        : value;
  }
  return out;
}

/** Each language's messages, loaded only when a request needs it. */
const LOADERS: Record<Locale, () => Promise<{ default: Messages }>> = {
  en: async () => ({ default: en }),
  es: () => import("./messages/es.json"),
  fr: () => import("./messages/fr.json"),
  it: () => import("./messages/it.json"),
  pt: () => import("./messages/pt.json"),
  hi: () => import("./messages/hi.json"),
  ja: () => import("./messages/ja.json"),
  zh: () => import("./messages/zh.json"),
};

async function loadMessages(locale: Locale): Promise<Messages> {
  if (locale === DEFAULT_LOCALE) return en;
  const own = (await LOADERS[locale]()).default;
  return withEnglishFallback(en, own);
}

export default getRequestConfig(async () => {
  const locale = resolveLocale(
    (await cookies()).get(LOCALE_COOKIE)?.value,
    (await headers()).get("accept-language"),
  );
  return { locale, messages: (await loadMessages(locale)) as typeof en };
});
