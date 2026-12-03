# fRedirect

Short links you own, on your own domain. The ad's query string (utm tags, click ids) is carried to the destination, a sale reported by the network's postback is matched back to the click, and a link can stop on a bonus page, a password, or an opt-in form before it sends people on. It is the app that runs [fredirect.com](https://fredirect.com).

- Links on free subdomains (`yourname.fredirect.com`), on domains you forward, or on customers' own domains (SaaS mode)
- Redirect or bonus page, per-device destinations, expiry, password, tracking pixels
- Opt-in before the redirect into HighLevel or beehiiv
- Click, sale and subscriber stats; postback URL per link; webhooks
- Connect Cloudflare to forward a domain in one click
- An MCP server, so Claude, ChatGPT or Gemini can create and edit links
- A site settings page for admins: your name, logo, colour, recommended (affiliate) links, privacy policy and terms
- Accessible (Radix, React Aria) and translated into 8 languages

It runs on [HighLevel's AI Studio](https://www.gohighlevel.com/?fp_ref=actioneditor) (TanStack Start on Cloudflare Workers, with AI Studio Cloud for the database and sign-in), plus a small Cloudflare Worker for the link domains.

> **Affiliate links.** The HighLevel links in this README are affiliate links: if you sign up through them, the author of fRedirect may earn a commission, at no cost to you. The app also recommends HighLevel, beehiiv, SparkLoop and a domain registrar through the author's affiliate links until you put your own in on its settings page (step 7).

MIT licensed. See [LICENSE](LICENSE).

---

## Run your own copy

You need:

- A HighLevel account with AI Studio. [Sign up for HighLevel](https://www.gohighlevel.com/?fp_ref=actioneditor) (affiliate link) if you don't have one.
- A GitHub account.
- A domain for the app, with its DNS on Cloudflare (a free Cloudflare plan is enough).
- Node.js or Bun on your computer, for the Worker and the git steps.

### 1. Create the AI Studio project

1. In your HighLevel sub-account, open **AI Studio** and create a new project. Any starting prompt is fine: its code is replaced in step 2.
2. In the project, connect it to GitHub. AI Studio creates a repository and keeps it in sync both ways: what you push there shows up in the project, and what AI Studio's assistant changes is committed there.
3. In the project, **Enable Cloud**. This creates the database and sign-in, and commits a `.env` with the Cloud project's public address and publishable key.

### 2. Put this code into that repository

```sh
git clone https://github.com/<you>/<your-ai-studio-repo>.git my-fredirect
cd my-fredirect
git remote add upstream https://github.com/action-editor/fredirect.git
git fetch upstream
git merge upstream/main --allow-unrelated-histories -X theirs -m "Start from fRedirect"
# Keep the .env that AI Studio Cloud wrote for *your* project:
git show ORIG_HEAD:.env > .env && git add .env && git commit -m "Keep this project's Cloud settings"
```

```sh
git push
```

There is no code to edit for your domain: the app reads it from the `SITE_URL` secret (step 4). To change more than the name, logo, colour and links that Site settings covers (step 7), edit the home page in `src/lib/home.html` and the copy in `src/lib/i18n/messages/*.json`.

Later, to pick up fixes from this repository: `git fetch upstream && git merge upstream/main`.

### 3. Create the database tables

AI Studio does not run migration files by itself. Ask its chat:

> Run the SQL in `supabase/migrations/20261202170000_fredirect_schema.sql`, then `supabase/migrations/20261203090000_site_settings.sql`, then `supabase/migrations/20261203120000_connect_codes.sql` on Cloud, as written.

When you pull a newer version of this repository later, check the list in [`supabase/migrations/README.md`](supabase/migrations/README.md) for files you have not run yet and ask the chat to run those the same way. The other `.sql` files in that folder are AI Studio's copies of SQL it ran for fredirect.com; don't run them.

They create the tables with row-level security on and no public access: only the server reads and writes them.

### 4. Add the secrets

In AI Studio, open the secrets form (or ask the chat to "add a secret") and add:

| Secret | Needed | What it is |
|---|---|---|
| `SITE_URL` | Yes, once your domain is connected (step 5) | Your app's address, e.g. `https://links.example.com`. The MCP address, postback and invite links, QR codes, Connect Cloudflare and the free `yourname.<domain>` link names all use it. Until it is set, the app uses its `<project>.vibepreview.app` address on its own; opened on any other domain without it, the app shows a page saying to add it. |
| `LINK_ZONE` | Optional | Make free link names under another domain than `SITE_URL`'s (`yourname.<LINK_ZONE>`). Forwarded domains then go to `fwd.<LINK_ZONE>`. |
| `SESSION_SECRET` | Yes | Signs the session cookie and encrypts saved tokens. Make one with `openssl rand -hex 32`. |
| `LINK_PROXY_SECRET` | Yes | Shared with the link Worker (step 6). Another `openssl rand -hex 32`. |
| `CLOUDFLARE_OAUTH_CLIENT_ID`, `CLOUDFLARE_OAUTH_CLIENT_SECRET` | For "Connect Cloudflare" | See [Forwarding domains automatically](#forwarding-domains-automatically). |
| `CLOUDFLARE_SAAS_ZONE_ID`, `CLOUDFLARE_SAAS_API_TOKEN`, `SAAS_CNAME_TARGET` | For SaaS mode | See [SaaS mode](#saas-mode-customers-own-domains). |
| `BEEHIIV_API_KEY`, `BEEHIIV_PUBLICATION_ID` | Optional | The "email me news" box on sign-up adds people to your beehiiv publication. |
| `ADMIN_EMAILS` | Yes, for settings | Comma-separated emails of the site's admins. They get the **Site settings** page (step 7) and may claim reserved link names such as `go.<your domain>`. |
| `CONNECT_CLIENTS` | Optional | Apps allowed to connect a person's account with one click (the `/connect` page), as JSON: `{"actioneditor": {"name": "Action Editor", "secret": "<openssl rand -hex 32>", "redirectUris": ["https://actioneditor.com/api/fredirect/callback", "https://www.actioneditor.com/api/fredirect/callback"]}}`. List every address the app is reached at, with and without www. See [Link it to Action Editor](#link-it-to-action-editor). The app gets an API key on the account, named after it; the person can remove it any time. Leave it out and no app can connect this way (API keys still work). |

### 5. Publish and connect your domain

1. Press **Publish**. The app goes live at `<project>.vibepreview.app`. Open it, sign up with your email, and check the link manager loads.
2. **Publish → Add domain**, enter your domain, and choose **Add record manually**. AI Studio shows two records, typically an `A` record for `@` and a `CNAME` for `www`.
3. In Cloudflare → your domain → **DNS → Records**, add or edit those two records exactly as shown, with the proxy **off** (grey cloud, "DNS only"). AI Studio serves them and issues the certificate.
4. Back in AI Studio, press **Verify DNS**. After a few minutes the app answers on your domain, and the `vibepreview.app` address redirects to it.
5. Add the secret `SITE_URL` with your domain's address, e.g. `https://links.example.com`. Until you do, the app on your domain shows a "Finish setting up this site" page that says exactly this. Reload; if the page still shows, press **Publish → Update**.

The app now works on your domain. Links need step 6.

### 6. Serve links: the wildcard record and the link Worker

AI Studio serves one domain per project, so the link domains go through a small Worker on your Cloudflare zone that passes each request to the app and tells it which domain was asked for.

1. In Cloudflare → DNS → Records, add: type `AAAA`, name `*`, address `100::`, proxy **on** (orange cloud). `100::` is a placeholder: the Worker answers before anything would be sent there.
2. Deploy it, giving the same address as `SITE_URL`. Nothing to edit: the script makes the Worker's settings from the address, deploys it, and asks for `LINK_PROXY_SECRET` (paste the same value as the app's secret).

   ```sh
   npx wrangler login
   node workers/link-proxy/deploy.mjs https://links.example.com
   ```

   If you set `LINK_ZONE`, add `--link-zone <that domain>`. If the link domain is a subdomain inside a Cloudflare zone (`links.example.com` in the zone `example.com`), add `--zone example.com`. `--dry-run` shows what it would deploy. Run the same command again after pulling a newer version of this repository.

3. Test: in the link manager add `test.<your domain>`, create a link on it, and open it. `node workers/link-proxy/test.mjs` tests the Worker's routing on its own.

The Workers free plan allows 100,000 requests a day; Workers Paid ($5/month) raises that to 10 million.

That's the **simple setup**: everyone gets free `name.<your domain>` link domains, with no limit and nothing to configure per name.

---

### 7. Brand it: Site settings

Sign in with an address from `ADMIN_EMAILS` and open **Site settings** in the link manager's header (or go to `/settings`). There you set:

- **Brand:** the site's name, a logo (an image address or an upload under 200 KB, also used as the tab icon) and the accent colour. They apply to the home page, the app, the sign-in pages and the translated text.
- **Recommended links:** the HighLevel, HighLevel affiliate program, beehiiv, SparkLoop and domain-registrar links the app and home page recommend, and the offer the home page shows in its example frame. Empty fields use this repository's defaults, which are the author's affiliate links, so put in your own to earn the referrals.
- **Privacy policy and terms:** who runs the site and a support email, which fill in the built-in pages at `/privacy` and `/terms`, or your own text in Markdown. The built-in text describes what this code collects; it is not legal advice.

Settings are stored in the `site_settings` table and can take up to a minute to reach every page. The home page's words are in `src/lib/home.html`; edit that file if you want to change more than the name, logo, colour and links.

## More: other people's domains

There are three ways for a user's own domain (say `go.example.com`) to serve links. They can be combined.

### Forwarding (free, any DNS host)

The domain redirects every path to your forward host, keeping the path and query string:

```
https://go.example.com/sale?utm_source=fb  →  302  →  https://fwd.<your domain>/go.example.com/sale?utm_source=fb
```

The Worker serves that as `go.example.com`, so the link, its stats and its postbacks all belong to `go.example.com`. A user adds the domain in the link manager, sets up that redirect at their DNS host, and presses **Check DNS**. In Cloudflare it is one **Rules → Redirect Rules** rule:

- When: hostname equals `go.example.com`
- Then: dynamic redirect to `concat("https://fwd.<your domain>/go.example.com", http.request.uri.path)`, status 302, **preserve query string** on
- And a DNS record for `go.example.com` that is proxied (for example `AAAA` `100::`)

The address bar ends on `fwd.<your domain>` for bonus pages and forms. For plain redirects nobody notices.

### Forwarding domains automatically

With **Connect Cloudflare**, the app writes that record and rule itself when a user adds a domain that is in their Cloudflare account.

1. Create a Cloudflare OAuth client (Cloudflare dashboard → your account → OAuth clients; Cloudflare asks you to prove you own the publisher domain with a TXT record).
2. Scopes: `zone.read`, `dns.write`, `dynamic-redirect.write`, `offline_access`. In the dashboard these are **Zone: Read** and **DNS: Edit** (under DNS & Zones) and **Dynamic URL Redirects: Edit** (under Rules & Configuration); offline access comes with the Refresh Token grant.
3. Redirect URI: `https://<your domain>/api/auth/cloudflare/callback`.
4. Put its ID and secret in the `CLOUDFLARE_OAUTH_CLIENT_ID` and `CLOUDFLARE_OAUTH_CLIENT_SECRET` secrets, then **Publish → Update** so the live site reads them.
5. Test it: sign in on your domain, press **Connect Cloudflare**, approve the permissions, and add a spare name from one of your zones (such as `go.yourdomain.com`). The app adds an `AAAA 100::` proxied record and a redirect rule named `fRedirect: …` in that zone.

Users then press **Connect Cloudflare** in the link manager. They can also share a connected account, one domain or one link with someone else through invite links.

### SaaS mode (customers' own domains)

For users who want their own domain to stay in the address bar, or whose DNS is not on Cloudflare, turn on [Cloudflare for SaaS](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/) on your zone. The user adds one `CNAME` and Cloudflare issues their certificate. Cloudflare includes 100 custom hostnames free, then charges per hostname.

1. Cloudflare → your domain → **SSL/TLS → Custom Hostnames → Enable Cloudflare for SaaS**.
2. Add a proxied record for the fallback origin, for example `AAAA` `links` `100::`, and set **Fallback Origin** to `links.<your domain>`.
3. Deploy the Worker again with `--saas` (`node workers/link-proxy/deploy.mjs https://links.example.com --saas`), so it also answers for custom hostnames.
4. Create an API token for that zone only, with **SSL and Certificates: Edit**.
5. Add the secrets `CLOUDFLARE_SAAS_ZONE_ID` (the zone id from the domain's Overview page), `CLOUDFLARE_SAAS_API_TOKEN`, and `SAAS_CNAME_TARGET` (`links.<your domain>`).

Now, when a user adds a domain that is not in a connected Cloudflare account, the app creates the custom hostname and shows the records to add: the `CNAME` to `links.<your domain>`, plus any `TXT` records Cloudflare asks for. **Check DNS** turns it active once the domain is served. Removing the domain removes the custom hostname.

---

## Connect an AI assistant (MCP)

Each account has an API token in the link manager. The MCP server is at

```
https://<your domain>/api/mcp?key=<token>
```

Paste it as a custom connector in Claude, ChatGPT or Gemini. The tools create, edit, list and delete links, read stats, make QR codes, add and check domains, and send invites. The REST API is at `https://<your domain>/api/v1/links` with `Authorization: Bearer <token>`.

## Link it to Action Editor

[Action Editor](https://actioneditor.com) can show a person's fRedirect links in its editor (list, make, copy, QR, click counts) once they press **Connect fRedirect** in its Settings. fRedirect asks them to allow it and hands Action Editor an API key on their account.

**Your own copy, on actioneditor.com.** Nothing to set up: in Action Editor, open **Settings → fRedirect → Use my own fRedirect**, enter your copy's address (e.g. `https://links.example.com`) and the API token from its link manager, and press **Connect my fRedirect**. Action Editor checks the token against your copy and from then on lists, makes and counts links there. You can add several this way, alongside fredirect.com, and pick one as the default; the editor's Links tab lets you switch between them. Disconnect only makes Action Editor forget that token; it keeps working everywhere else.

**One-click Connect.** The **Connect fRedirect** button (an Allow page instead of a token) reaches only the one fRedirect site an Action Editor server is set up for: fredirect.com, for actioneditor.com. To give your copy that button, run your own Action Editor and set it up as below.

To give your own Action Editor one-click Connect to your copy of fRedirect:

1. Make a secret: `openssl rand -hex 32`.
2. **In fRedirect's AI Studio**, make sure `supabase/migrations/20261203120000_connect_codes.sql` has been run (step 3 runs it for a new copy), then add the secret `CONNECT_CLIENTS` on one line:

   ```json
   {"actioneditor": {"name": "Action Editor", "secret": "<the secret>",
     "redirectUris": ["https://<your Action Editor>/api/fredirect/callback",
                      "https://www.<your Action Editor>/api/fredirect/callback"]}}
   ```

   List every address Action Editor is reached at, with and without `www`: a person's Action Editor sign-in counts only on the address they signed in at, and the Connect returns there. An address missing from the list shows "This app cannot connect".
3. **In Action Editor's environment**, set `FREDIRECT_ORIGIN` to your fRedirect address (e.g. `https://links.example.com`) and `FREDIRECT_CLIENT_SECRET` to the same secret, then redeploy so it reads them. (`FREDIRECT_CLIENT_ID` only if you named the client something other than `actioneditor`.)
4. Test: sign in to Action Editor, open Settings, press **Connect fRedirect**, then **Allow**. Settings should say "Connected to fRedirect as <your email>", and links you make in Action Editor appear in fRedirect with their clicks.

To check the secret without a browser, post a made-up code: `{"error":"invalid_grant"}` means the client and secret match; `invalid_client` means `CONNECT_CLIENTS` is missing, is not valid JSON, or holds a different secret.

```
curl -X POST https://<your fRedirect>/api/connect/token -H 'content-type: application/json' \
  -d '{"client_id":"actioneditor","client_secret":"<the secret>","code":"x","redirect_uri":"https://<your Action Editor>/api/fredirect/callback"}'
```

A person disconnects from Action Editor's Settings, or by deleting the "Action Editor" API key in fRedirect.

## Working on the code

```sh
bun install
bun run dev        # local server; needs the Cloud values in .env. It uses localhost as the site's address unless SITE_URL is set
bun run build
bunx tsc --noEmit
```

- Pages are TanStack Start routes in `src/routes/`. API handlers are written as `src/app/**/route.ts` files with `GET`/`POST` exports; after adding or moving one, run `node scripts/generate-server-routes.mjs` to regenerate `src/routes/api/**`.
- Sign-in is AI Studio Cloud's Supabase Auth (email code or password); the session is our own signed `fr_session` cookie.
- Tables are only read and written with the service role on the server (`src/lib/supabase/service.ts`).
- `AGENTS.md` has more detail for people (and coding agents) changing the code.

Pushing to the repository connected to AI Studio updates the project. In AI Studio, the chat then shows a card for the new commit: press **Update preview** on it first, wait for the preview to build, and only then press **Publish → Update**. Publishing before the preview has rebuilt puts the previous build live. If you push again while a build is running, the earlier build may show "Build couldn't complete"; the newer one replaces it.
