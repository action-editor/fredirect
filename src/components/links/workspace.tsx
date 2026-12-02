import * as Tabs from "@radix-ui/react-tabs";
import { useTranslations } from "use-intl";
import { AffiliateLinksPanel } from "@/components/links/AffiliateLinksPanel";
import { ShortLinksPanel } from "@/components/links/ShortLinksPanel";

/** The link manager's two tabs (Radix Tabs: arrow keys move between them, the panels are labelled). */
export function FredirectWorkspace({
  initialApiToken,
}: {
  initialApiToken: { id: string; key: string } | null;
}) {
  const t = useTranslations("appPages.fredirectApp");
  const tab =
    "rounded-md px-3 py-1.5 text-2 text-gray-11 data-[state=active]:bg-sky-9 data-[state=active]:text-black data-[state=active]:font-semibold focus-visible:outline-2 focus-visible:outline-sky-11";
  return (
    <Tabs.Root defaultValue="links">
      <Tabs.List aria-label={t("tabsLabel")} className="px-5 pt-4 flex gap-2">
        <Tabs.Trigger value="links" className={tab}>
          {t("tabLinks")}
        </Tabs.Trigger>
        <Tabs.Trigger value="affiliate" className={tab}>
          {t("tabAffiliate")}
        </Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="links">
        <ShortLinksPanel accountSession initialApiToken={initialApiToken} />
      </Tabs.Content>
      <Tabs.Content value="affiliate">
        <AffiliateLinksPanel ownerScope />
      </Tabs.Content>
    </Tabs.Root>
  );
}
