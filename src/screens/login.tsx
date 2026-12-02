import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { useTranslations } from "use-intl";
import { AppLoginForm } from "@/components/app-login-form";
import { readFirstPartyInternalUserId } from "@/lib/auth/first-party-session";
import { updatesBoxStartsTicked } from "@/lib/newsletter";
import { internalUserHasShortLinkAccess } from "@/lib/short-links/product-access";
import { safeNextPath } from "@/lib/sites/next-path";
import { searchText } from "@/search";
import { SiteMark } from "@/components/site/brand";

/** Error codes in `?error=` that have their own copy under login.page.errors. */
const ERROR_CODES = new Set([
  "signing_key_missing",
  "missing_params",
  "invalid_or_expired_state",
  "auth_failed",
  "confirm_email",
  "no_email",
  "unverified_email",
]);

export type LoginSearch = { next?: string; error?: string; updates?: string };

export type LoginPageData = {
  /** Where a signed-in account goes, checked to be a path on this site. */
  next: string;
  /** `?error=` as it came: a code with its own copy, or text to show as it is. */
  error: string | null;
  initialUpdates: boolean;
};

export function loginSearch(search: Record<string, unknown>): LoginSearch {
  return {
    next: searchText(search.next),
    error: searchText(search.error),
    updates: searchText(search.updates),
  };
}

/** What the page needs. Sends an account that is already signed in onwards. */
export const getLoginPage = createServerFn({ method: "GET" })
  .validator((data: LoginSearch) => data)
  .handler(async ({ data }): Promise<LoginPageData> => {
    const next = safeNextPath(data.next);
    if (!data.error) {
      const userId = await readFirstPartyInternalUserId();
      if (userId && (await internalUserHasShortLinkAccess(userId))) throw redirect({ href: next });
    }
    const initialUpdates =
      data.updates !== undefined
        ? data.updates === "1"
        : updatesBoxStartsTicked(getRequestHeader("cf-ipcountry"));
    return { next, error: data.error || null, initialUpdates };
  });

export function LoginPage({ data }: { data: LoginPageData }) {
  const t = useTranslations("login.page");
  const error = data.error
    ? ERROR_CODES.has(data.error)
      ? t(`errors.${data.error}` as never)
      : data.error
    : null;
  return (
    <main className="min-h-screen bg-gray-1 text-gray-12 antialiased">
      <div className="max-w-md mx-auto px-4 py-24 text-center">
        <p className="text-6 font-extrabold tracking-tight mb-3">
          <a href="/">
            <SiteMark />
          </a>
        </p>
        <h1 className="text-7 font-extrabold tracking-tight mb-3">{t("signIn")}</h1>
        <p className="text-gray-11 mb-8">{t("fredirectIntro")}</p>
        {error ? (
          <p
            role="alert"
            className="mb-6 text-2 text-red-12 bg-red-2/60 border border-red-6 rounded-xl px-4 py-3"
          >
            {error}
          </p>
        ) : null}
        <AppLoginForm next={data.next} initialUpdates={data.initialUpdates} />
      </div>
    </main>
  );
}
