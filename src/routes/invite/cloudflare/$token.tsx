import { createFileRoute } from "@tanstack/react-router";
import { useTranslations } from "use-intl";
import { DomainInviteCard, domainInviteSearch } from "@/screens/domain-invite";

/** /invite/cloudflare/<token>: accept an invite (src/screens/domain-invite.tsx). */
export const Route = createFileRoute("/invite/cloudflare/$token")({
  validateSearch: domainInviteSearch,
  component: CloudflareInvitePage,
});

function CloudflareInvitePage() {
  const { token } = Route.useParams();
  const { error } = Route.useSearch();
  const t = useTranslations("appPages.domainInvite");
  return (
    <DomainInviteCard
      kind="cloudflare"
      token={token}
      error={error}
      title={t("cloudflare.title")}
      detail={t("cloudflare.body")}
      acceptLabel={t("accept")}
      signInLabel={t("signInFirst")}
    />
  );
}
