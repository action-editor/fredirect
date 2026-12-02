import { createFileRoute } from "@tanstack/react-router";
import { useTranslations } from "use-intl";
import { DomainInviteCard, domainInviteSearch } from "@/screens/domain-invite";

/** /invite/zone/<token>: accept an invite (src/screens/domain-invite.tsx). */
export const Route = createFileRoute("/invite/zone/$token")({
  validateSearch: domainInviteSearch,
  component: ZoneInvitePage,
});

function ZoneInvitePage() {
  const { token } = Route.useParams();
  const { error } = Route.useSearch();
  const t = useTranslations("appPages.domainInvite");
  return (
    <DomainInviteCard
      kind="zone"
      token={token}
      error={error}
      title={t("zone.title")}
      detail={t("zone.body")}
      acceptLabel={t("accept")}
      signInLabel={t("signInFirst")}
    />
  );
}
