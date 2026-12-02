import { redirect } from "@tanstack/react-router";
import { createServerFn, useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useTranslations } from "use-intl";
import { readFirstPartyInternalUserId } from "@/lib/auth/first-party-session";
import {
  acceptCloudflareInvite,
  acceptDomainInvite,
  acceptLinkInvite,
  acceptZoneInvite,
} from "@/lib/short-links/domain-access";
import { translateDomainError } from "@/lib/short-links/domain-error-keys";

/**
 * The four link-sharing invites, which are one page with different words:
 * /invite/cloudflare/<token> (a Cloudflare connection), /invite/domain/<token>
 * (a link domain), /invite/link/<token> (one short link) and
 * /invite/zone/<token> (a Cloudflare zone).
 *
 * The page itself reads nothing: the token is only checked when Accept is
 * pressed, by the library function for that kind of invite.
 */

const INVITE_KINDS = ["cloudflare", "domain", "link", "zone"] as const;
export type DomainInviteKind = (typeof INVITE_KINDS)[number];

/**
 * Accept an invite for the signed-in account. Always answers with a redirect:
 * to sign in (and back here) when nobody is signed in, back to the invite
 * with the reason when it could not be accepted, to the app when it was.
 */
const acceptInvite = createServerFn({ method: "POST" })
  .validator((data: { kind: DomainInviteKind; token: string }) => {
    // Both values come from the browser. The token is checked against the
    // invite tables by the library; here it only has to be text.
    if (!data || typeof data.token !== "string" || !INVITE_KINDS.includes(data.kind)) {
      throw new Error("Invalid invite");
    }
    return { kind: data.kind, token: data.token };
  })
  .handler(async ({ data }) => {
    const next = `/invite/${data.kind}/${data.token}`;
    const userId = await readFirstPartyInternalUserId();
    if (!userId) throw redirect({ href: `/login?next=${encodeURIComponent(next)}` });

    let result: { ok: boolean; error?: string };
    if (data.kind === "cloudflare") result = await acceptCloudflareInvite(userId, data.token);
    else if (data.kind === "domain") result = await acceptDomainInvite(userId, data.token);
    else if (data.kind === "link") result = await acceptLinkInvite(userId, data.token);
    else result = await acceptZoneInvite(userId, data.token);

    if (!result.ok) {
      throw redirect({ href: `${next}?error=${encodeURIComponent(result.error ?? "")}` });
    }
    throw redirect({ href: "/app" });
  });

/** `?error=<text>`: why the last Accept failed, in the library's English. */
export function domainInviteSearch(search: Record<string, unknown>): { error?: string } {
  return { error: typeof search.error === "string" ? search.error : undefined };
}

export function DomainInviteCard({
  kind,
  token,
  error,
  title,
  detail,
  acceptLabel,
  signInLabel,
}: {
  kind: DomainInviteKind;
  token: string;
  error?: string;
  title: string;
  detail: string;
  acceptLabel: string;
  signInLabel: string;
}) {
  const tErr = useTranslations("appPages.domainErrors");
  // useServerFn makes the router follow the redirect the server function answers with.
  const accept = useServerFn(acceptInvite);
  const [busy, setBusy] = useState(false);
  const next = `/invite/${kind}/${token}`;
  return (
    <div className="min-h-screen bg-gray-1 flex items-center justify-center px-4">
      <div className="max-w-md w-full rounded-2xl border border-gray-6 bg-gray-1 p-8 flex flex-col gap-4">
        <h1 className="text-6 font-bold text-gray-12">{title}</h1>
        <p className="text-2 text-gray-11">{detail}</p>
        {error ? <p className="text-2 text-red-11">{translateDomainError(error, tErr)}</p> : null}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setBusy(true);
            void accept({ data: { kind, token } }).finally(() => setBusy(false));
          }}
        >
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-indigo-9 py-3 text-2 font-bold text-white"
          >
            {acceptLabel}
          </button>
        </form>
        <a
          href={`/login?next=${encodeURIComponent(next)}`}
          className="text-2 text-indigo-11 font-semibold"
        >
          {signInLabel}
        </a>
      </div>
    </div>
  );
}
