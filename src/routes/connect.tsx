import { createFileRoute } from "@tanstack/react-router";
import { ConnectPage, connectSearch, getConnectPage } from "@/screens/connect";

/** /connect: let another app manage this account's links (src/screens/connect.tsx). */
export const Route = createFileRoute("/connect")({
  validateSearch: connectSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getConnectPage({ data: deps }),
  gcTime: 0,
  head: () => ({ meta: [{ title: "Connect" }, { name: "robots", content: "noindex" }] }),
  component: ConnectRoute,
});

function ConnectRoute() {
  return <ConnectPage data={Route.useLoaderData()} />;
}
