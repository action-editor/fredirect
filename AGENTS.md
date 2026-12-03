<!-- VIBE:BEGIN -->
> [!IMPORTANT]
> This project is connected to AI Studio. Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on AI Studio's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to AI Studio and show up in
> the editor, so keep the branch in a working state.
<!-- VIBE:END -->

## fRedirect

This app is fRedirect (fredirect.com): short links on the owner's own domains, bonus pages, click and conversion stats, postbacks, Cloudflare DNS connect, affiliate programs and audiences (beehiiv, HighLevel private integration token). MIT licensed; keep every dependency MIT-compatible.

- Pages are TanStack routes in `src/routes` (`/`, `/app`, `/settings`, `/login`, `/signup`, `/terms`, `/privacy`, `/invite/*`). `/` is the home page (`src/lib/home.html`, with the site settings applied by `src/lib/home-page.ts`) except on a custom link domain, where it is that domain's root link.
- Site settings (`src/lib/site-settings.ts`, stored in `site_settings` row 1, read through `src/lib/site-settings.server.ts`): name, logo, accent colour, recommended links, operator, support email, and Markdown privacy/terms (`src/screens/legal.tsx`, built-in text in `src/lib/legal-defaults.ts`). `/settings` is for `ADMIN_EMAILS` only. Components read them with `useSiteBrand()` (`src/components/site/brand.tsx`); never hard-code the brand or an affiliate link elsewhere, and draw the wordmark with `<SiteMark />`. Messages that say "f(Redirect)" or "fRedirect" are rewritten to the site's name in the root loader. The settings page is English only, since it is for whoever runs the site.
- API handlers live in `src/app/**/route.ts` (written as `GET(request)` functions). `src/routes/api/**` and `src/routes/$slug/index.ts` are generated from them: after adding or removing a handler run `node scripts/generate-server-routes.mjs`. Do not edit the generated files.
- `src/compat/*` adapts the request/response helpers those handlers use.
- Sign-in is Cloud's Supabase Auth (email code or password) on the server; the session is the signed `fr_session` cookie (`src/lib/auth/signing.ts`). The browser never queries the database: every table has RLS on with no policies and is read with the service-role key (`src/lib/supabase/service.ts`).
- `/connect` (`src/screens/connect.tsx`, `src/lib/connect/`): an app listed in `CONNECT_CLIENTS` sends a person here; Allow (`/api/connect/authorize`) returns a one-time code to the app's listed return address, and the app's server trades it with its secret for an `ec_` API key (`POST /api/connect/token`; `DELETE` with the key revokes it). Action Editor connects this way.
- Text is translated (use-intl) in `src/lib/i18n/messages/<locale>.json` for en, es, fr, it, pt, hi, ja, zh. Add a key to all eight.
- The schema is `supabase/migrations/*.sql`, run in order through AI Studio's chat (it does not run migration files itself). It holds no data.
- Cloud secrets the app reads: `SESSION_SECRET` (required), `CLOUDFLARE_OAUTH_CLIENT_ID` / `CLOUDFLARE_OAUTH_CLIENT_SECRET`, `BEEHIIV_API_KEY` / `BEEHIIV_PUBLICATION_ID` (newsletter box), `ADMIN_EMAILS`, `LINK_PROXY_SECRET` (same value as the link Worker's secret), `CONNECT_CLIENTS` (apps that may connect an account through `/connect`).

### Link domains

- `name.fredirect.com`: free, unlimited. A proxied wildcard `*.fredirect.com` (AAAA `100::`) in the fredirect.com zone sends every subdomain to the Worker in `workers/link-proxy`, which fetches the app at `APP_ORIGIN` with `x-fr-host` and the visitor's IP and country. `src/lib/link-proxy.ts` (called from `src/server.ts`) trusts those headers only with `LINK_PROXY_SECRET`.
- Own domains are forwarded: `go.example.com/<path>` redirects (302, query kept) to `fwd.fredirect.com/go.example.com/<path>`, which the Worker serves as go.example.com. With the zone in a connected Cloudflare account, `integrations/cloudflare/forward.ts` writes a proxied placeholder record and a Single Redirect rule (OAuth scope `dynamic-redirect.write`); otherwise the user sets the redirect up by hand. Check DNS probes the domain for that redirect (`domainForwards` in `lib/short-links/link-hosting.ts`).
- Deploy the Worker with `node workers/link-proxy/deploy.mjs https://fredirect.com` (it writes the gitignored `wrangler.generated.jsonc`: routes, `APP_ORIGIN`, and `LINK_ZONE` only when it differs; there is no wrangler.toml to edit). `node workers/link-proxy/test.mjs` tests its routing.
- The app's domain comes from the `SITE_URL` secret (and optional `LINK_ZONE`), read in `src/site.config.ts`: the server reads the environment, and the root route writes the same values into the page as `window.__FR_SITE__` so browser code sees them. Use `SITE_DOMAIN` / `SITE_ORIGIN` / `LINK_ZONE` / `FORWARD_HOST` from there; nothing else should hard-code fredirect.com. Without `SITE_URL`, `src/lib/site-gate.ts` (run by `src/server.ts` before the app's modules load) keeps the first request's host when it is `*.vibepreview.app` or localhost, and answers every other host with a 503 setup page (JSON under `/api/`).
- SaaS mode (optional, `src/lib/short-links/saas.ts`): with `CLOUDFLARE_SAAS_ZONE_ID`, `CLOUDFLARE_SAAS_API_TOKEN` and `SAAS_CNAME_TARGET` set, a domain outside a connected Cloudflare account becomes a Cloudflare for SaaS custom hostname. The Worker marks its responses `x-fredirect: link-proxy`, which Check DNS accepts.
- README.md is the public setup guide for running a copy on AI Studio; keep it in step with these steps.
