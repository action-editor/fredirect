import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getLinks, createLink, deleteLink } from "@/lib/links.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { Copy, Trash2, ExternalLink, Plus } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — f(Redirect)" },
      { name: "description", content: "Create and manage your short links." },
      { property: "og:title", content: "Dashboard — f(Redirect)" },
      { property: "og:description", content: "Create and manage your short links." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DashboardPage,
});

function DashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fetchLinks = useServerFn(getLinks);
  const createLinkFn = useServerFn(createLink);
  const deleteLinkFn = useServerFn(deleteLink);

  const { data: links = [], isLoading } = useQuery({
    queryKey: ["links"],
    queryFn: fetchLinks,
  });

  const [url, setUrl] = useState("");
  const [slug, setSlug] = useState("");

  const createMutation = useMutation({
    mutationFn: (vars: { url: string; slug: string }) => createLinkFn({ data: vars }),
    onSuccess: (row) => {
      queryClient.invalidateQueries({ queryKey: ["links"] });
      setUrl("");
      setSlug("");
      toast.success("Short link created");
      const full = `${window.location.origin}/${row.slug}`;
      navigator.clipboard?.writeText(full);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Failed to create link"),
  });

  const deleteMutation = useMutation({
    mutationFn: (vars: { id: string }) => deleteLinkFn({ data: vars }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["links"] });
      toast.success("Link deleted");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Failed to delete"),
  });

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/" });
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <Link to="/" className="text-lg font-bold tracking-tight text-foreground">
            f(Redirect)
          </Link>
          <Button variant="ghost" size="sm" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Your links</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Create short links you own. Track every click.
        </p>

        <Card className="mt-6">
          <CardContent className="pt-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate({ url, slug });
              }}
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-2">
                <Label htmlFor="url">Destination URL</Label>
                <Input
                  id="url"
                  type="url"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://your-long-url.com/very/long/path"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="slug">Custom slug (optional)</Label>
                <Input
                  id="slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="auto-generated if left blank"
                />
              </div>
              <Button type="submit" disabled={createMutation.isPending} className="self-start">
                <Plus className="mr-2 h-4 w-4" />
                {createMutation.isPending ? "Creating…" : "Create short link"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="mt-8">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading your links…</p>
          ) : links.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No links yet. Create your first one above.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {links.map((link) => {
                const full = `${typeof window !== "undefined" ? window.location.origin : ""}/${link.slug}`;
                return (
                  <li key={link.id}>
                    <Card>
                      <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-semibold text-foreground">{full}</span>
                            <button
                              onClick={() => navigator.clipboard?.writeText(full)}
                              className="text-muted-foreground transition-colors hover:text-foreground"
                              aria-label="Copy link"
                            >
                              <Copy className="h-4 w-4" />
                            </button>
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-muted-foreground transition-colors hover:text-foreground"
                              aria-label="Open destination"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          </div>
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            → {link.url}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {link.clicks} {link.clicks === 1 ? "click" : "clicks"}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => deleteMutation.mutate({ id: link.id })}
                          disabled={deleteMutation.isPending}
                          aria-label="Delete link"
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </CardContent>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </main>
    </div>
  );
}
