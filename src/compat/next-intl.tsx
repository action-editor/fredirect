/**
 * `next-intl` is use-intl with Next.js wiring around it. Off Next.js the hooks
 * come straight from use-intl; this file is only here while the old import
 * name is still in the code (docs/plans/tanstack-start.md).
 */
import type { ComponentProps } from "react";
import { IntlProvider, useLocale, useMessages, useTimeZone } from "use-intl";

export * from "use-intl";

type ProviderProps = Partial<ComponentProps<typeof IntlProvider>> & { children?: React.ReactNode };

/** With no props it passes on the language and messages of the provider above it. */
export function NextIntlClientProvider(props: ProviderProps) {
	if (props.locale && props.messages) {
		return <IntlProvider {...(props as ComponentProps<typeof IntlProvider>)} />;
	}
	return <Inherited {...props} />;
}

function Inherited(props: ProviderProps) {
	const locale = useLocale();
	const messages = useMessages();
	const timeZone = useTimeZone();
	return (
		<IntlProvider locale={locale} messages={messages} timeZone={timeZone} {...props}>
			{props.children}
		</IntlProvider>
	);
}
