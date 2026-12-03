import type { QueryClient } from "@tanstack/react-query";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  ErrorComponentProps,
  HeadContent,
  Outlet,
  Scripts,
  useRouter,
} from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { type ReactNode, useEffect } from "react";
import { IntlProvider, useTranslations } from "use-intl";
import { getRequestIntl } from "@/compat/next-intl-server";
import type { Locale } from "@/lib/i18n/locales";
import { DEFAULT_ACCENT, rebrandMessages } from "@/lib/site-settings";
import { getSiteBrand } from "@/lib/site-settings.server";
import { reportVibeError } from "@/lib/vibe-error-reporting";
import { siteGlobalScript } from "@/site.config";
import appCss from "../styles.css?url";

/** A language's messages: text, in groups by name. */
type Messages = { [key: string]: string | Messages };

/**
 * The reader's language and its messages (lib/i18n/request.ts), and the site's
 * branding from /settings (lib/site-settings.ts), which every page reads
 * through useSiteBrand().
 */
const getRootData = createServerFn({ method: "GET" }).handler(async () => {
  const [{ locale, messages }, site] = await Promise.all([getRequestIntl(), getSiteBrand()]);
  return {
    locale: locale as Locale,
    messages: rebrandMessages(messages as Messages, site.siteName),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    site,
  };
});

/** CSS that puts the site's accent colour in place of the default sky blue. */
function accentCss(accent: string): string | null {
  if (accent === DEFAULT_ACCENT || !/^#[0-9a-f]{6}$/i.test(accent)) return null;
  return `html:root, html.dark { --brand: ${accent}; --sky-9: ${accent}; --sky-11: ${accent}; }`;
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: () => getRootData(),
  // The language does not change between pages of one visit.
  staleTime: Number.POSITIVE_INFINITY,
  head: ({ loaderData }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: `${loaderData?.site.siteName ?? "f(Redirect)"}: short links you own` },
      {
        name: "description",
        content:
          "Short links on your own domain, with click and conversion stats, bonus pages and Cloudflare DNS set up for you.",
      },
      { property: "og:title", content: loaderData?.site.siteName ?? "f(Redirect)" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  component: RootComponent,
  notFoundComponent: NotFound,
  errorComponent: RootError,
});

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { locale, messages, timeZone, site } = Route.useLoaderData();
  const accent = accentCss(site.accentColor);
  return (
    <html lang={locale} className="dark">
      <head>
        {/* The site's domain for code in the browser (site.config.ts). First, before any script. */}
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: our own JSON of two checked domain names */}
        <script dangerouslySetInnerHTML={{ __html: siteGlobalScript() }} />
        <HeadContent />
        {site.logoUrl ? <link rel="icon" href={site.logoUrl} /> : null}
        {accent ? <style>{accent}</style> : null}
      </head>
      <body className="antialiased">
        <IntlProvider locale={locale} messages={messages} timeZone={timeZone}>
          <QueryClientProvider client={queryClient}>
            <Outlet />
          </QueryClientProvider>
        </IntlProvider>
        <Scripts />
      </body>
    </html>
  );
}

function NotFound() {
  const t = useTranslations("appPages.fredirectApp");
  return (
    <main className="min-h-screen bg-gray-1 text-gray-12 flex items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-8 font-bold">404</h1>
        <p className="mt-2 text-gray-11">{t("notFound")}</p>
        <a href="/" className="mt-6 inline-block text-sky-11 font-semibold">
          {t("home")}
        </a>
      </div>
    </main>
  );
}

/**
 * The last boundary: the root's own data could not be read, or an error got
 * past every page. A document of its own, with inline colours and English text,
 * because neither the stylesheet nor the messages can be counted on here.
 */
function RootError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const err = error instanceof Error ? error : new Error(String(error));
  useEffect(() => {
    console.error(err);
    reportVibeError(err, { boundary: "tanstack_root_error_component" });
  }, [err]);
  return (
    <html lang="en" style={{ backgroundColor: "#111", color: "#eee", colorScheme: "dark" }}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Something went wrong</title>
      </head>
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif" }}>
        <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
          <div style={{ textAlign: "center", maxWidth: 420 }}>
            <h1 style={{ fontSize: 20 }}>This page didn't load</h1>
            <p style={{ color: "#aaa" }}>
              Something went wrong on our end. Try again, or go back home.
            </p>
            <p>
              <button
                type="button"
                onClick={() => {
                  void router.invalidate();
                  reset();
                }}
              >
                Try again
              </button>{" "}
              <a href="/" style={{ color: "#7cc7f5" }}>
                Go home
              </a>
            </p>
          </div>
        </main>
        <Scripts />
      </body>
    </html>
  );
}
