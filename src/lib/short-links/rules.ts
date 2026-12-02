import { isPrivateImportHost } from "@/lib/sites/private-import-host";
import { SITE_DOMAIN } from "@/site.config";
import type { ExpireUnit } from "@/lib/short-links/expiry";

export const RESERVED_SLUGS = new Set([
	"api",
	"app",
	"assets",
	"avatar-invite",
	"cloned-voice-invite",
	"coming-soon",
	"connect",
	"content-rewards-ai",
	"dashboard",
	"discover",
	"document",
	"experiences",
	"ext",
	"extension",
	"favicon",
	"inspiration-invite",
	"live",
	"login",
	"mcp",
	"object-invite",
	"plan",
	"projects",
	"recorder",
	"set",
	"set-invite",
	"start",
	"storyline-invite",
	"team",
	"trial",
	"ugc",
	"upgrade",
	"upload",
	"worker",
	"go",
	"l",
	"_next",
]);

export const PIXEL_PROVIDERS = [
	"meta",
	"ga4",
	"google_ads",
	"tiktok",
	"linkedin",
	"x",
	"pinterest",
	"snapchat",
	"reddit",
] as const;

export type PixelProvider = (typeof PIXEL_PROVIDERS)[number];
export const DEVICE_CLASSES = ["mobile", "tablet", "desktop", "agent"] as const;
export type DeviceClass = (typeof DEVICE_CLASSES)[number];
export type LinkMode = "redirect" | "bonus";
export type OpenIn = "page" | "tab" | "iframe";
export type VisitKind = "redirect" | "bridge" | "bonus";

export type DeviceRule = {
	device: DeviceClass;
	destinationUrl: string;
	expiresAt: string | null;
	/** When this device's visit ends. Separate from expiresAt, which only ends a device-specific address. */
	visitExpiresAt?: string | null;
	/** Per visitor on this device. After it ends, this device uses the main destination. */
	visitTtl?: { amount: number; unit: ExpireUnit } | null;
};

export type PixelInput = {
	provider: PixelProvider;
	pixelId: string;
	label: string | null;
};

const PIXEL_ID: Record<PixelProvider, RegExp> = {
	meta: /^\d{5,20}$/,
	ga4: /^G-[A-Z0-9]{4,20}$/i,
	google_ads: /^AW-\d{5,20}$/i,
	tiktok: /^[A-Z0-9]{10,40}$/i,
	linkedin: /^\d{5,15}$/,
	x: /^[A-Z0-9]{4,30}$/i,
	pinterest: /^\d{8,20}$/,
	snapchat: /^[0-9a-f-]{8,40}$/i,
	reddit: /^[A-Z0-9_]{4,30}$/i,
};

const PLATFORM_HOSTS = new Set([
	"extensiblecontent.com",
	"www.extensiblecontent.com",
	"extendcontent.com",
	"www.extendcontent.com",
]);

export function normalizeHost(host: string): string {
	return host.replace(/:\d+$/, "").trim().toLowerCase().replace(/\.$/, "");
}

export function isPlatformLinkHost(host: string): boolean {
	return PLATFORM_HOSTS.has(normalizeHost(host));
}

export function platformGroupKey(host: string): string | null {
	const h = normalizeHost(host);
	if (h === "extensiblecontent.com" || h === "www.extensiblecontent.com")
		return "extensiblecontent.com";
	if (h === "extendcontent.com" || h === "www.extendcontent.com")
		return "extendcontent.com";
	return null;
}

/** Hosts that must never query the short-link tables for a slug. */
export function isKnownNonLinkHost(host: string): boolean {
	const h = normalizeHost(host);
	if (!h) return true;
	if (h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1")
		return true;
	if (h.endsWith(".vercel.app")) return true;
	if (h.includes("contentrewardsai.com") || h.includes("contentrewardsapp.com"))
		return true;
	if (h === SITE_DOMAIN || h === `www.${SITE_DOMAIN}`) return true;
	if (h === "actioneditor.com" || h === "www.actioneditor.com") return true;
	if (h.endsWith(".whop.com")) return true;
	return false;
}

export function dedicatedHostSet(raw: string | undefined): Set<string> {
	const set = new Set<string>();
	for (const part of (raw ?? "").split(",")) {
		const host = normalizeHost(part);
		if (host) set.add(host);
	}
	return set;
}

export function cleanSlug(raw: unknown): string | null {
	if (raw == null) return "";
	if (typeof raw !== "string") return null;
	const slug = raw.trim().toLowerCase();
	if (!slug) return "";
	if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(slug)) return null;
	if (slug.endsWith("-")) return null;
	if (RESERVED_SLUGS.has(slug)) return null;
	return slug;
}

export function cleanHttpUrl(raw: unknown): string | null {
	if (typeof raw !== "string") return null;
	const url = raw.trim();
	if (!url || url.length > 2048) return null;
	try {
		const parsed = new URL(url);
		if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
			return null;
		return url;
	} catch {
		return null;
	}
}

export function cleanOptionalHttpUrl(raw: unknown): string | null {
	if (raw == null) return null;
	if (typeof raw !== "string") return null;
	if (!raw.trim()) return null;
	return cleanHttpUrl(raw);
}

export function blockKey(hostname: string): string {
	return normalizeHost(hostname).replace(/^www\./, "");
}

export function isBlockedHost(
	hostname: string,
	blocked: Iterable<string>,
): boolean {
	const key = blockKey(hostname);
	for (const row of blocked) {
		if (blockKey(row) === key) return true;
	}
	return false;
}

export function destinationHost(url: string): string | null {
	try {
		return new URL(url).hostname;
	} catch {
		return null;
	}
}

export function isUnsafeFetchHost(hostname: string): boolean {
	const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
	if (isPrivateImportHost(host)) return true;
	// IPv6 unique-local and link-local ranges; only for IPv6 literals.
	if (
		host.includes(":") &&
		(host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80"))
	)
		return true;
	return false;
}

export function cleanPixel(
	providerRaw: unknown,
	idRaw: unknown,
	labelRaw: unknown,
): PixelInput | null {
	if (
		typeof providerRaw !== "string" ||
		!PIXEL_PROVIDERS.includes(providerRaw as PixelProvider)
	)
		return null;
	const provider = providerRaw as PixelProvider;
	if (typeof idRaw !== "string") return null;
	const pixelId = idRaw.trim();
	if (!PIXEL_ID[provider].test(pixelId)) return null;
	let label: string | null = null;
	if (
		provider === "google_ads" &&
		typeof labelRaw === "string" &&
		labelRaw.trim()
	) {
		const trimmed = labelRaw.trim();
		if (!/^[\w./-]{1,80}$/.test(trimmed)) return null;
		label = trimmed;
	}
	return { provider, pixelId, label };
}

export function classifyDevice(userAgent: string): DeviceClass {
	const ua = userAgent.toLowerCase();
	if (
		/bot\b|crawler|spider|slurp|gptbot|chatgpt-user|claudebot|anthropic-ai|perplexity|bytespider|facebookexternalhit|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|google-extended|ccbot|amazonbot|applebot|petalbot|semrush|ahrefs|mj12bot|dotbot|headless/.test(
			ua,
		)
	)
		return "agent";
	if (/ipad|tablet|playbook|silk|android(?!.*mobile)/.test(ua)) return "tablet";
	if (/mobi|iphone|ipod|android.*mobile|windows phone|iemobile/.test(ua))
		return "mobile";
	return "desktop";
}

export function pickDestination(input: {
	now: number;
	linkExpiresAt: string | null;
	expiredDestinationUrl?: string | null;
	destinationUrl: string;
	device: DeviceClass;
	rules: DeviceRule[];
}):
	| { status: "expired"; url: string | null }
	| { status: "ok"; url: string; matchedDevice: boolean } {
	if (input.linkExpiresAt) {
		const at = Date.parse(input.linkExpiresAt);
		if (Number.isFinite(at) && at <= input.now)
			return { status: "expired", url: input.expiredDestinationUrl || null };
	}
	const rule = input.rules.find((row) => row.device === input.device);
	if (rule?.visitExpiresAt) {
		const visitEnd = Date.parse(rule.visitExpiresAt);
		if (Number.isFinite(visitEnd) && visitEnd <= input.now)
			return { status: "expired", url: input.expiredDestinationUrl || null };
	}
	if (rule) {
		const ruleEnd = rule.expiresAt ? Date.parse(rule.expiresAt) : NaN;
		const live =
			!rule.expiresAt || (Number.isFinite(ruleEnd) && ruleEnd > input.now);
		if (live)
			return { status: "ok", url: rule.destinationUrl, matchedDevice: true };
	}
	return { status: "ok", url: input.destinationUrl, matchedDevice: false };
}

export function visitKind(mode: LinkMode, pixelCount: number): VisitKind {
	if (mode === "bonus") return "bonus";
	if (pixelCount > 0) return "bridge";
	return "redirect";
}

/** Click query values replace the same key on the destination. Repeated keys stay repeated. */
export function mergeDestinationUrl(
	destination: string,
	incoming: URLSearchParams,
	extras?: Record<string, string>,
): string {
	const base = new URL(destination);
	const keys = new Set<string>(incoming.keys());
	for (const key of keys) {
		base.searchParams.delete(key);
		for (const value of incoming.getAll(key))
			base.searchParams.append(key, value);
	}
	if (extras) {
		for (const [key, value] of Object.entries(extras)) {
			base.searchParams.delete(key);
			base.searchParams.append(key, value);
		}
	}
	return base.toString();
}

export function framingFromHeaders(headers: {
	get(name: string): string | null;
}): "allowed" | "blocked" {
	const xfo = (headers.get("x-frame-options") ?? "").toLowerCase();
	if (xfo.includes("deny") || xfo.includes("sameorigin")) return "blocked";
	const csp = headers.get("content-security-policy") ?? "";
	const match = /frame-ancestors\s+([^;]+)/i.exec(csp);
	if (!match) return "allowed";
	const value = match[1].trim().toLowerCase();
	if (value === "'none'" || value === "none") return "blocked";
	if (value === "'self'" || value === "self") return "blocked";
	return "allowed";
}

export const FRAME_CAP = 8;

export function frameUrls(
	destinationUrl: string,
	cardUrls: string[],
): string[] {
	const out: string[] = [];
	for (const url of [destinationUrl, ...cardUrls]) {
		if (!url || out.includes(url)) continue;
		out.push(url);
		if (out.length >= FRAME_CAP) break;
	}
	return out;
}

export function cleanHostname(raw: unknown): string | null {
	if (typeof raw !== "string") return null;
	let host = raw.trim().toLowerCase();
	host = host
		.replace(/^https?:\/\//, "")
		.replace(/\/.*$/, "")
		.replace(/\.$/, "");
	if (!host || host.length > 253 || host.includes("..")) return null;
	if (!/^[a-z0-9.-]+$/.test(host)) return null;
	if (!host.includes(".")) return null;
	if (isUnsafeFetchHost(host)) return null;
	if (isPlatformLinkHost(host)) return null;
	return host;
}
