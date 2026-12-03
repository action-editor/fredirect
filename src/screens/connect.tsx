import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useTranslations } from "use-intl";
import { SiteMark } from "@/components/site/brand";
import { readFirstPartyInternalUserId } from "@/lib/auth/first-party-session";
import {
  allowedRedirect,
  getConnectClient,
  MAX_STATE_LENGTH,
  withParams,
} from "@/lib/connect/clients";
import { getServiceSupabase } from "@/lib/supabase/service";
import { searchText } from "@/search";

/**
 * /connect: another app (CONNECT_CLIENTS) asks to manage this account's links. Allow posts to
 * /api/connect/authorize, which sends the browser back with a one-time code; Cancel goes back
 * with error=access_denied.
 */
export type ConnectSearch = { client_id?: string; redirect_uri?: string; state?: string };

export type ConnectPageData =
  | { ok: false }
  | {
      ok: true;
      clientId: string;
      clientName: string;
      redirectUri: string;
      state: string;
      email: string | null;
      cancelUrl: string;
      appHost: string;
    };

export function connectSearch(search: Record<string, unknown>): ConnectSearch {
  return {
    client_id: searchText(search.client_id),
    redirect_uri: searchText(search.redirect_uri),
    state: searchText(search.state),
  };
}

export const getConnectPage = createServerFn({ method: "GET" })
  .validator((data: ConnectSearch) => data)
  .handler(async ({ data }): Promise<ConnectPageData> => {
    const client = getConnectClient(data.client_id);
    const redirectUri = client ? allowedRedirect(client, data.redirect_uri) : null;
    if (!client || !redirectUri) return { ok: false };
    const state = (data.state ?? "").slice(0, MAX_STATE_LENGTH);
    const userId = await readFirstPartyInternalUserId();
    if (!userId) {
      const here = `/connect?${new URLSearchParams({
        client_id: client.id,
        redirect_uri: redirectUri,
        state,
      })}`;
      throw redirect({ href: `/login?${new URLSearchParams({ next: here })}` });
    }
    const { data: user } = await getServiceSupabase()
      .from("users")
      .select("email")
      .eq("id", userId)
      .maybeSingle();
    return {
      ok: true,
      clientId: client.id,
      clientName: client.name,
      redirectUri,
      state,
      email: user?.email ?? null,
      cancelUrl: withParams(redirectUri, { error: "access_denied", state }),
      appHost: new URL(redirectUri).host,
    };
  });

export function ConnectPage({ data }: { data: ConnectPageData }) {
  const t = useTranslations("publicPages.connect");
  return (
    <main className="min-h-screen bg-gray-1 text-gray-12 antialiased">
      <div className="max-w-md mx-auto px-4 py-24 text-center">
        <p className="text-6 font-extrabold tracking-tight mb-6">
          <a href="/">
            <SiteMark />
          </a>
        </p>
        {data.ok ? (
          <>
            <h1 className="text-7 font-extrabold tracking-tight mb-3">
              {t("title", { app: data.clientName })}
            </h1>
            <p className="text-gray-11 mb-2">{t("body", { app: data.clientName })}</p>
            <p className="text-gray-11 text-2 mb-8">
              {data.email ? t("account", { email: data.email }) : null} {t("revoke")}
            </p>
            <form method="post" action="/api/connect/authorize" className="flex flex-col gap-3">
              <input type="hidden" name="client_id" value={data.clientId} />
              <input type="hidden" name="redirect_uri" value={data.redirectUri} />
              <input type="hidden" name="state" value={data.state} />
              <button
                type="submit"
                className="block w-full py-4 px-6 rounded-xl bg-sky-9 text-black font-bold text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-11"
              >
                {t("allow")}
              </button>
              <a
                href={data.cancelUrl}
                className="block w-full py-4 px-6 rounded-xl border border-gray-7 bg-gray-2 text-gray-12 font-bold text-center hover:bg-gray-3"
              >
                {t("cancel")}
              </a>
            </form>
            <p className="text-gray-10 text-1 mt-6">{t("returnsTo", { host: data.appHost })}</p>
          </>
        ) : (
          <>
            <h1 className="text-7 font-extrabold tracking-tight mb-3">{t("unknownTitle")}</h1>
            <p className="text-gray-11">{t("unknownBody")}</p>
          </>
        )}
      </div>
    </main>
  );
}
