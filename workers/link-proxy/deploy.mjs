#!/usr/bin/env node
/**
 * Deploys the link Worker for your domain. Nothing to edit: the domain comes from
 * the command line.
 *
 *   npx wrangler login                                  (once)
 *   node workers/link-proxy/deploy.mjs https://links.example.com
 *
 * Options:
 *   --link-zone <domain>  free link names live under this domain, if it is not the
 *                         app's own (the same value as the app's LINK_ZONE secret)
 *   --zone <domain>       the Cloudflare zone the routes go in, if the link zone is a
 *                         subdomain of it (for links.example.com: example.com)
 *   --saas                also serve customers' own hostnames on the zone (SaaS mode)
 *   --name <name>         the Worker's name (default fredirect-link-proxy)
 *   --dry-run             build and show what would be deployed, and stop
 *
 * It writes wrangler.generated.jsonc next to this file, runs `wrangler deploy` with it,
 * and then asks for LINK_PROXY_SECRET if the Worker does not have it yet (set the
 * environment variable LINK_PROXY_SECRET to give it without being asked).
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

function domainFrom(raw) {
  const value = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value) ? value : "";
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
const flags = {};
const positional = [];
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--saas" || arg === "--dry-run") flags[arg.slice(2)] = true;
  else if (arg.startsWith("--")) flags[arg.slice(2)] = args[++i];
  else positional.push(arg);
}

const site = domainFrom(positional[0]);
if (!site) {
  fail(
    "Usage: node workers/link-proxy/deploy.mjs <your app's address, e.g. https://links.example.com> [--link-zone d] [--zone d] [--saas] [--name n] [--dry-run]",
  );
}
const linkZone = flags["link-zone"] ? domainFrom(flags["link-zone"]) : site;
if (!linkZone) fail("--link-zone is not a domain");
const zone = flags.zone ? domainFrom(flags.zone) : linkZone;
if (!zone) fail("--zone is not a domain");
if (linkZone !== zone && !linkZone.endsWith(`.${zone}`)) {
  fail(`The link zone ${linkZone} is not inside the Cloudflare zone ${zone}.`);
}
const name = flags.name || "fredirect-link-proxy";

const vars = { APP_ORIGIN: `https://${site}` };
if (linkZone !== site) vars.LINK_ZONE = linkZone;

const routes = [{ pattern: `*.${linkZone}/*`, zone_name: zone }];
if (flags.saas) routes.push({ pattern: "*/*", zone_name: zone });

const config = {
  name,
  main: "src/index.js",
  compatibility_date: "2026-11-01",
  workers_dev: false,
  routes,
  vars,
};
const configPath = join(here, "wrangler.generated.jsonc");
writeFileSync(
  configPath,
  `// Written by deploy.mjs: change the command, not this file.\n${JSON.stringify(config, null, 2)}\n`,
);

console.log(
  `Worker ${name}: ${routes.map((r) => r.pattern).join(", ")} in zone ${zone} → ${vars.APP_ORIGIN}`,
);

function wrangler(wranglerArgs, options = {}) {
  return spawnSync("npx", ["--yes", "wrangler", ...wranglerArgs], {
    cwd: here,
    stdio: options.capture
      ? ["ignore", "pipe", "pipe"]
      : options.input
        ? ["pipe", "inherit", "inherit"]
        : "inherit",
    input: options.input,
    encoding: "utf8",
  });
}

const deploy = wrangler([
  "deploy",
  "--config",
  configPath,
  ...(flags["dry-run"] ? ["--dry-run"] : []),
]);
if (deploy.status !== 0) process.exit(deploy.status ?? 1);
if (flags["dry-run"]) process.exit(0);

const list = wrangler(["secret", "list", "--config", configPath, "--format", "json"], {
  capture: true,
});
let hasSecret = false;
try {
  hasSecret = JSON.parse(list.stdout).some((s) => s.name === "LINK_PROXY_SECRET");
} catch {
  // a new Worker, or an older wrangler: ask for it
}
const given = process.env.LINK_PROXY_SECRET?.trim();
if (hasSecret && !given) {
  console.log("LINK_PROXY_SECRET is already set on the Worker.");
} else {
  if (!given) console.log("Enter the same value as the app's LINK_PROXY_SECRET secret:");
  const put = wrangler(
    ["secret", "put", "LINK_PROXY_SECRET", "--config", configPath],
    given ? { input: given } : {},
  );
  if (put.status !== 0) process.exit(put.status ?? 1);
}
console.log(`Done. Test it: open https://anything.${linkZone}/ (the app answers for that name).`);
