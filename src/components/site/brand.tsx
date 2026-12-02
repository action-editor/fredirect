import { getRouteApi } from "@tanstack/react-router";
import type { SiteBrand } from "@/lib/site-settings";

const rootApi = getRouteApi("__root__");

/** The site's name, logo, colour and links, set on /settings. */
export function useSiteBrand(): SiteBrand {
  return rootApi.useLoaderData().site;
}

/**
 * The site's wordmark: the logo and name when the admin set them, else the
 * f(Redirect) wordmark.
 */
export function SiteMark({
  className = "",
  showName = true,
}: {
  className?: string;
  showName?: boolean;
}) {
  const site = useSiteBrand();
  if (site.defaultMark) {
    return (
      <span className={className}>
        f<span className="text-sky-11">(</span>Redirect<span className="text-sky-11">)</span>
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      {site.logoUrl ? (
        <img src={site.logoUrl} alt={showName ? "" : site.siteName} className="h-[1.4em] w-auto" />
      ) : null}
      {showName || !site.logoUrl ? <span>{site.siteName}</span> : null}
    </span>
  );
}
