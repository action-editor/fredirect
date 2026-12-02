import { createFileRoute, redirect, notFound } from "@tanstack/react-router";
import { resolveSlug } from "@/lib/links.functions";

export const Route = createFileRoute("/$slug")({
  head: () => ({
    meta: [
      { title: "Redirecting… — f(Redirect)" },
      { name: "description", content: "Short link redirect." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ params }) => {
    const url = await resolveSlug({ data: { slug: params.slug } });
    if (!url) throw notFound();
    throw redirect({ to: url });
  },
  notFoundComponent: () => (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-6 text-center">
      <h1 className="text-5xl font-bold tracking-tight text-foreground">404</h1>
      <p className="text-sm text-muted-foreground">This short link doesn't exist.</p>
      <a
        href="/"
        className="mt-2 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        Go home
      </a>
    </div>
  ),
  component: () => null,
});
