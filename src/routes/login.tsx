import { createFileRoute } from "@tanstack/react-router";
import { getLoginPage, LoginPage, loginSearch } from "@/screens/login";

/** /login: email code or password (src/screens/login.tsx). */
export const Route = createFileRoute("/login")({
  validateSearch: loginSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getLoginPage({ data: deps }),
  gcTime: 0,
  component: LoginRoute,
});

function LoginRoute() {
  return <LoginPage data={Route.useLoaderData()} />;
}
