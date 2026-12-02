import { createFileRoute } from "@tanstack/react-router";
import { getLegalText, LegalPage, TITLES } from "@/screens/legal";

export const Route = createFileRoute("/terms")({
  loader: () => getLegalText({ data: "terms" }),
  head: () => ({ meta: [{ title: TITLES.terms }] }),
  component: Page,
});

function Page() {
  const { custom } = Route.useLoaderData();
  return <LegalPage kind="terms" custom={custom} />;
}
