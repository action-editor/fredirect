import { createFileRoute } from "@tanstack/react-router";
import { getLegalText, LegalPage, TITLES } from "@/screens/legal";

export const Route = createFileRoute("/privacy")({
  loader: () => getLegalText({ data: "privacy" }),
  head: () => ({ meta: [{ title: TITLES.privacy }] }),
  component: Page,
});

function Page() {
  const { custom } = Route.useLoaderData();
  return <LegalPage kind="privacy" custom={custom} />;
}
