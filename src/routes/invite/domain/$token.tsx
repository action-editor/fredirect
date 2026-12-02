import { createFileRoute } from "@tanstack/react-router";
import { useTranslations } from "use-intl";
import { DomainInviteCard, domainInviteSearch } from "@/screens/domain-invite";

/** /invite/domain/<token>: accept a shared link domain (src/screens/domain-invite.tsx). */
export const Route = createFileRoute("/invite/domain/$token")({
  validateSearch: domainInviteSearch,
  component: DomainInvitePage,
});

function DomainInvitePage() {
  const { token } = Route.useParams();
  const { error } = Route.useSearch();
  const t = useTranslations("publicPages.inviteDomain");
  const tCommon = useTranslations("publicPages.inviteCommon");
  return (
    <DomainInviteCard
      kind="domain"
      token={token}
      error={error}
      title={t("title")}
      detail={t("body")}
      acceptLabel={tCommon("accept")}
      signInLabel={t("signInFirst")}
    />
  );
}
