import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "f(Redirect) — Short links you own." },
      {
        name: "description",
        content: "f(Redirect) — short links you own.",
      },
      { property: "og:title", content: "f(Redirect)" },
      { property: "og:description", content: "Short links you own." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">
      <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">f(Redirect)</h1>
      <p className="text-lg text-muted-foreground">Short links you own.</p>
    </div>
  );
}
