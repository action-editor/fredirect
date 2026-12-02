/** Postbacks on fredirect.com hit the same handler as the other public host. */
export const FREDIRECT_POSTBACK_ORIGIN = "https://fredirect.com";

export function postbackUrlForHost(postbackUrl: string, host: string): string {
	if (!isFredirectHost(host)) return postbackUrl;
	try {
		const url = new URL(postbackUrl);
		return `${FREDIRECT_POSTBACK_ORIGIN}${url.pathname}${url.search}`;
	} catch {
		return postbackUrl;
	}
}

/** Public origin that may receive a fredirect login handoff. */
export function fredirectReturnOrigin(
	origin: string,
	env: string | undefined = process.env.NODE_ENV,
): string | null {
	let url: URL;
	try {
		url = new URL(origin);
	} catch {
		return null;
	}
	if (url.protocol !== "https:" && url.protocol !== "http:") return null;
	if (isFredirectHost(url.host)) {
		return url.protocol === "https:" ? url.origin : null;
	}
	if (
		env !== "production" &&
		(url.hostname === "localhost" || url.hostname === "127.0.0.1")
	) {
		return url.origin;
	}
	return null;
}

/** Apex and www for the f(Redirect) marketing site. */
export function isFredirectHost(host: string): boolean {
	const normalized = host
		.replace(/:\d+$/, "")
		.trim()
		.toLowerCase()
		.replace(/\.$/, "");
	return normalized === "fredirect.com" || normalized === "www.fredirect.com";
}

/**
 * Real fredirect hosts, plus `?site=fredirect` outside production so the
 * link manager can be opened on localhost.
 */
export function isFredirectSurface(
	host: string,
	site?: string | null,
	env: string | undefined = process.env.NODE_ENV,
): boolean {
	if (isFredirectHost(host)) return true;
	return env !== "production" && site === "fredirect";
}
