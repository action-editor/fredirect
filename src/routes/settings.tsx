import { createFileRoute } from "@tanstack/react-router";
import { loadSiteSettings, SiteSettingsPage } from "@/screens/site-settings";

/** /settings: the site's branding, links and legal text, for its admins. */
export const Route = createFileRoute("/settings")({
  loader: () => loadSiteSettings(),
  // Read fresh on every visit: it is the admin's own data.
  gcTime: 0,
  head: () => ({ meta: [{ title: "Site settings" }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { stored } = Route.useLoaderData();
  return <SiteSettingsPage stored={stored} />;
}
