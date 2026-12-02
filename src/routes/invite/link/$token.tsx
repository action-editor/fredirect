import { createFileRoute } from "@tanstack/react-router";
import { useTranslations } from "use-intl";
import { DomainInviteCard, domainInviteSearch } from "@/screens/domain-invite";

/** /invite/link/<token>: accept an invite (src/screens/domain-invite.tsx). */
export const Route = createFileRoute("/invite/link/$token")({
  validateSearch: domainInviteSearch,
  component: LinkInvitePage,
});

function LinkInvitePage() {
  const { token } = Route.useParams();
  const { error } = Route.useSearch();
  const t = useTranslations("appPages.domainInvite");
  return (
    <DomainInviteCard
      kind="link"
      token={token}
      error={error}
      title={t("link.title")}
      detail={t("link.body")}
      acceptLabel={t("accept")}
      signInLabel={t("signInFirst")}
    />
  );
}
