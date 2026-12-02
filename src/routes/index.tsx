import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ArrowRight, Link2, ShieldCheck, BarChart3 } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "f(Redirect) — Short links you own." },
      {
        name: "description",
        content: "f(Redirect) — create short links you own, with click tracking. No black boxes.",
      },
      { property: "og:title", content: "f(Redirect) — Short links you own." },
      { property: "og:description", content: "Create short links you own, with click tracking." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setSignedIn(!!data.user));
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
        <span className="text-lg font-bold tracking-tight text-foreground">f(Redirect)</span>
        <Button asChild variant="ghost" size="sm">
          <Link to={signedIn ? "/dashboard" : "/auth"}>{signedIn ? "Dashboard" : "Sign in"}</Link>
        </Button>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
          <Link2 className="h-3 w-3" />
          Short links you own
        </span>
        <h1 className="mt-6 max-w-2xl text-5xl font-bold tracking-tight text-foreground sm:text-6xl">
          Short links that are <span className="text-primary">yours</span>.
        </h1>
        <p className="mt-5 max-w-xl text-lg text-muted-foreground">
          Create clean, trackable short links in seconds. Own your data, see every click, and never
          lose a link to a service that disappears.
        </p>
        <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="gap-2">
            <Link to={signedIn ? "/dashboard" : "/auth"}>
              {signedIn ? "Go to dashboard" : "Get started free"}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/auth">Sign in</Link>
          </Button>
        </div>

        <div className="mt-16 grid w-full max-w-3xl gap-6 sm:grid-cols-3">
          <Feature
            icon={<Link2 className="h-5 w-5" />}
            title="Instant short links"
            body="Paste a long URL, get a short one. Pick your own slug or let us generate one."
          />
          <Feature
            icon={<BarChart3 className="h-5 w-5" />}
            title="Click tracking"
            body="See how many times each link was clicked, right on your dashboard."
          />
          <Feature
            icon={<ShieldCheck className="h-5 w-5" />}
            title="You own the data"
            body="Your links live in your account, secured by row-level access. No one else sees them."
          />
        </div>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-6 py-8 text-center text-xs text-muted-foreground">
        f(Redirect) — short links you own.
      </footer>
    </div>
  );
}

function Feature({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-card p-5 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="text-xs text-muted-foreground">{body}</p>
    </div>
  );
}
