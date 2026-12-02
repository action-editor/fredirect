import { createFileRoute } from "@tanstack/react-router";
import { NextRequest } from "@/compat/next-server";
import { homePageFor } from "@/lib/home-page";
import { getSiteBrand } from "@/lib/site-settings.server";
import { linkGroupForHost } from "@/lib/short-links/hosts";

/**
 * `/` decides by host. On a custom link domain (an active `link_domains` row,
 * such as go.example.com) the apex is that domain's root link, the slug "".
 * Everywhere else it is the site's own home page: a static document with the
 * site's settings applied (lib/home-page.ts).
 */
async function isLinkDomain(request: Request): Promise<boolean> {
  const host = request.headers.get("host") ?? new URL(request.url).host;
  return Boolean(await linkGroupForHost(host));
}

async function home(): Promise<Response> {
  return new Response(homePageFor(await getSiteBrand()), {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" },
  });
}

export const Route = createFileRoute("/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!(await isLinkDomain(request))) return home();
        const { renderVisit } = await import("@/app/[slug]/route");
        return renderVisit(new NextRequest(request), "");
      },
      POST: async ({ request }) => {
        if (!(await isLinkDomain(request))) return new Response(null, { status: 405 });
        const { submitLinkPassword } = await import("@/app/[slug]/route");
        return submitLinkPassword(new NextRequest(request), "");
      },
    },
  },
});
