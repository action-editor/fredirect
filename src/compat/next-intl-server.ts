/**
 * `next-intl/server` on TanStack Start, for the length of the move off
 * Next.js (docs/plans/tanstack-start.md). Server only. The language and its
 * messages come from lib/i18n/request.ts, as they do under Next.js.
 */
import { createTranslator } from "use-intl";
import requestConfig from "@/lib/i18n/request";

type RequestConfig = { locale: string; messages: Record<string, unknown>; timeZone?: string };

/** Under Next.js this registers the config; here it is just the function. */
export function getRequestConfig<T extends () => Promise<RequestConfig>>(fn: T): T {
	return fn;
}

export async function getRequestIntl(): Promise<RequestConfig> {
	return (requestConfig as unknown as () => Promise<RequestConfig>)();
}

export async function getLocale(): Promise<string> {
	return (await getRequestIntl()).locale;
}

export async function getMessages(): Promise<Record<string, unknown>> {
	return (await getRequestIntl()).messages;
}

export async function getTranslations(arg?: string | { locale?: string; namespace?: string }) {
	const { locale, messages } = await getRequestIntl();
	const namespace = typeof arg === "string" ? arg : arg?.namespace;
	return createTranslator({
		locale: (typeof arg === "object" && arg.locale) || locale,
		messages,
		namespace,
	} as Parameters<typeof createTranslator>[0]);
}
