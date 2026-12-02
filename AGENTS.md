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

- Pages are TanStack routes in `src/routes` (`/`, `/app`, `/login`, `/signup`, `/terms`, `/privacy`, `/invite/*`). `/` is the home page (`src/lib/home.html`) except on a custom link domain, where it is that domain's root link.
- API handlers live in `src/app/**/route.ts` (written as `GET(request)` functions). `src/routes/api/**` and `src/routes/$slug/index.ts` are generated from them: after adding or removing a handler run `node scripts/generate-server-routes.mjs`. Do not edit the generated files.
- `src/compat/*` adapts the request/response helpers those handlers use.
- Sign-in is Cloud's Supabase Auth (email code or password) on the server; the session is the signed `fr_session` cookie (`src/lib/auth/signing.ts`). The browser never queries the database: every table has RLS on with no policies and is read with the service-role key (`src/lib/supabase/service.ts`).
- Text is translated (use-intl) in `src/lib/i18n/messages/<locale>.json` for en, es, fr, it, pt, hi, ja, zh. Add a key to all eight.
- The schema is `supabase/migrations/20261202170000_fredirect_schema.sql`. It holds no data.
- Cloud secrets the app reads: `SESSION_SECRET` (required), `CLOUDFLARE_OAUTH_CLIENT_ID` / `CLOUDFLARE_OAUTH_CLIENT_SECRET`, `BEEHIIV_API_KEY` / `BEEHIIV_PUBLICATION_ID` (newsletter box), `ADMIN_EMAILS`.
