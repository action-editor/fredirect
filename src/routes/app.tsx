import { createFileRoute, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useTranslations } from "use-intl";
import { FredirectWorkspace } from "@/components/links/workspace";
import { SiteMark } from "@/components/site/brand";
import { getSessionOwner } from "@/lib/auth/session";
import { readFirstPartyInternalUserId } from "@/lib/auth/first-party-session";
import { ensureUserApiKey } from "@/lib/mcp/api-key";
import { internalUserHasShortLinkAccess } from "@/lib/short-links/product-access";

/** /app: the link manager, for a signed-in account. */
const getLinkManager = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await readFirstPartyInternalUserId();
  if (!userId || !(await internalUserHasShortLinkAccess(userId))) {
    throw redirect({ href: `/login?${new URLSearchParams({ next: "/app" })}` });
  }
  // The account's own API key, which the link manager shows and copies.
  let initialApiToken: { id: string; key: string } | null = null;
  try {
    initialApiToken = await ensureUserApiKey(userId);
  } catch (err) {
    console.error("[fredirect] api token", err);
  }
  const isAdmin = Boolean(await getSessionOwner());
  return { initialApiToken, isAdmin };
});

export const Route = createFileRoute("/app")({
  loader: () => getLinkManager(),
  // The key is the account's own: the session is checked on every visit.
  gcTime: 0,
  component: LinkManagerPage,
});

function LinkManagerPage() {
  const t = useTranslations("appPages.fredirectApp");
  const { initialApiToken, isAdmin } = Route.useLoaderData();
  return (
    <div className="min-h-screen bg-gray-1 text-gray-12">
      <header className="border-b border-gray-6">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          {/* A plain link: the home page is its own document, sent by the server. */}
          <a href="/" className="font-extrabold tracking-tight text-4">
            <SiteMark />
          </a>
          <div className="flex items-center gap-4">
            {isAdmin ? (
              <a href="/settings" className="text-2 font-semibold text-gray-11">
                {t("siteSettings")}
              </a>
            ) : null}
            <a href="/api/auth/logout?next=/" className="text-2 font-semibold text-gray-11">
              {t("signOut")}
            </a>
          </div>
        </div>
      </header>
      <main className="max-w-3xl mx-auto py-6">
        <div className="openreel-editor rounded-xl border border-gray-6 bg-gray-3">
          <FredirectWorkspace initialApiToken={initialApiToken} />
        </div>
      </main>
    </div>
  );
}
