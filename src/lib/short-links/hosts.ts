import {
	dedicatedHostSet,
	isKnownNonLinkHost,
	isPlatformLinkHost,
	normalizeHost,
	platformGroupKey,
} from "@/lib/short-links/rules";
import { getServiceSupabase } from "@/lib/supabase/service";

type CacheRow = { groupKey: string | null; exp: number };

const cache = new Map<string, CacheRow>();
const TTL_MS = 60_000;

export function singleSlugPath(pathname: string): boolean {
	const parts = pathname.split("/").filter(Boolean);
	return parts.length === 1 && !parts[0].includes(".");
}

/**
 * Group key for a public host, or null when this host is not a short-link host.
 * Known product hosts return null without a database query.
 */
export async function linkGroupForHost(host: string): Promise<string | null> {
	const normalized = normalizeHost(host);
	if (!normalized || isKnownNonLinkHost(normalized)) return null;
	const platform = platformGroupKey(normalized);
	if (platform) return platform;
	const hit = cache.get(normalized);
	if (hit && hit.exp > Date.now()) return hit.groupKey;
	let groupKey: string | null = null;
	try {
		const supabase = getServiceSupabase();
		const { data } = await supabase
			.from("link_domains")
			.select("group_key, status, kind")
			.eq("hostname", normalized)
			.maybeSingle();
		if (data && data.kind === "custom" && data.status === "active") {
			groupKey = String(data.group_key);
		}
	} catch {
		groupKey = null;
	}
	cache.set(normalized, { groupKey, exp: Date.now() + TTL_MS });
	return groupKey;
}

export function rememberCustomHost(
	hostname: string,
	groupKey: string | null,
): void {
	cache.set(normalizeHost(hostname), { groupKey, exp: Date.now() + TTL_MS });
}

/** 404 response when a custom or dedicated host must not serve this path. */
export async function customDomainBlock(
	host: string,
	pathname: string,
): Promise<boolean> {
	const normalized = normalizeHost(host);
	if (!normalized || isKnownNonLinkHost(normalized)) return false;
	const dedicated = dedicatedHostSet(process.env.SHORT_LINK_DEDICATED_HOSTS);
	if (dedicated.has(normalized)) {
		if (pathname === "/api" || pathname.startsWith("/api/")) return false;
		if (pathname === "/") return false;
		return !singleSlugPath(pathname);
	}
	if (isPlatformLinkHost(normalized)) return false;
	const group = await linkGroupForHost(normalized);
	if (!group) return false;
	if (pathname === "/") return false;
	return !singleSlugPath(pathname);
}
