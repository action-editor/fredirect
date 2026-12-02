import { createServerFn } from "@tanstack/react-start";
import { Markdown } from "@/components/site/markdown";
import { SiteMark, useSiteBrand } from "@/components/site/brand";
import { defaultPrivacy, defaultTerms, LEGAL_UPDATED } from "@/lib/legal-defaults";
import { getStoredSiteSettings } from "@/lib/site-settings.server";

/**
 * /privacy and /terms: the text the site's admins saved on /settings, or the
 * built-in text (lib/legal-defaults.ts) with the site's details filled in.
 */
export type LegalKind = "privacy" | "terms";

export const TITLES: Record<LegalKind, string> = {
  privacy: "Privacy Policy",
  terms: "Terms and Acceptable Use",
};

/** The admin's own text, or null for the built-in one. */
export const getLegalText = createServerFn({ method: "GET" })
  .validator((kind: LegalKind) => {
    if (kind !== "privacy" && kind !== "terms") throw new Error("Unknown page");
    return kind;
  })
  .handler(async ({ data: kind }) => {
    const stored = await getStoredSiteSettings();
    return { custom: (kind === "privacy" ? stored.privacy : stored.terms) ?? null };
  });

export function LegalPage({ kind, custom }: { kind: LegalKind; custom: string | null }) {
  const site = useSiteBrand();
  const source = custom ?? (kind === "privacy" ? defaultPrivacy(site) : defaultTerms(site));
  return (
    <main className="dark min-h-screen bg-gray-1 text-gray-12 antialiased">
      <div className="max-w-2xl mx-auto px-5 py-16">
        <p className="text-2 font-bold mb-3">
          <a href="/">
            <SiteMark />
          </a>
        </p>
        <h1 className="text-7 font-extrabold tracking-tight mb-2">{TITLES[kind]}</h1>
        {custom ? null : <p className="text-2 text-gray-11 mb-8">{LEGAL_UPDATED}</p>}
        <div className="space-y-6 text-gray-11 leading-relaxed mt-6">
          <Markdown source={source} />
        </div>
      </div>
    </main>
  );
}
