import type { QueryClient } from "@tanstack/react-query";
import { QueryClientProvider } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Outlet, Scripts, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { type ReactNode, useEffect } from "react";
import { IntlProvider, useTranslations } from "use-intl";
import { getRequestIntl } from "@/compat/next-intl-server";
import type { Locale } from "@/lib/i18n/locales";
import { reportVibeError } from "@/lib/vibe-error-reporting";
import appCss from "../styles.css?url";

/** A language's messages: text, in groups by name. */
type Messages = { [key: string]: string | Messages };

/** The reader's language and its messages (lib/i18n/request.ts). */
const getRootData = createServerFn({ method: "GET" }).handler(async () => {
	const { locale, messages } = await getRequestIntl();
	return {
		locale: locale as Locale,
		messages: messages as Messages,
		timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
	};
});

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
	loader: () => getRootData(),
	// The language does not change between pages of one visit.
	staleTime: Number.POSITIVE_INFINITY,
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ title: "f(Redirect): short links you own" },
			{
				name: "description",
				content: "Short links on your own domain, with click and conversion stats, bonus pages and Cloudflare DNS set up for you.",
			},
			{ property: "og:title", content: "f(Redirect)" },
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
	const { locale, messages, timeZone } = Route.useLoaderData();
	return (
		<html lang={locale} className="dark">
			<head>
				<HeadContent />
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
function RootError({ error, reset }: { error: Error; reset: () => void }) {
	const router = useRouter();
	useEffect(() => {
		console.error(error);
		reportVibeError(error, { boundary: "tanstack_root_error_component" });
	}, [error]);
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
						<p style={{ color: "#aaa" }}>Something went wrong on our end. Try again, or go back home.</p>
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
