/**
 * The built-in privacy policy and terms, in the small Markdown that
 * components/site/markdown.tsx draws. A site's admins can replace either on
 * /settings; these describe what this code does, with the site's own name,
 * domain, operator and contact filled in.
 *
 * Pure.
 */
import type { SiteBrand } from "@/lib/site-settings";

export const LEGAL_UPDATED = "December 3, 2026";

function contact(site: SiteBrand): string {
  return site.supportEmail
    ? `[${site.supportEmail}](mailto:${site.supportEmail})`
    : "the contact details on this site";
}

export function defaultPrivacy(site: SiteBrand): string {
  const name = site.siteName;
  return `${name} at ${site.domain} makes short links, bonus pages and QR codes and counts their clicks and sales. It is run by ${site.operatorName} ("we"). Questions and requests go to ${contact(site)}.

## What we collect from account holders

- **Account details.** Your email address, and how you signed in (an emailed code or a password).
- **Your links.** The domains, links, destinations, bonus pages, pixels, webhooks and settings you create.
- **Connected accounts.** If you connect Cloudflare, the access tokens Cloudflare issues, stored encrypted, so the app can set up your domains. If you connect HighLevel or beehiiv for a sign-up form, the keys you paste, stored encrypted and used only to add the subscribers you collect.
- **API tokens.** The token that lets you or an AI assistant use the API. We keep only a hash of it.

## What we collect when someone opens a link

- **The click.** The time, the link, the referring site's domain, the country, and the device type (phone, tablet, desktop or automated agent).
- **A visitor fingerprint for counting.** A one-way hash of the IP address, browser and day, so repeat clicks are counted once. We do not store the IP address itself.
- **Sales.** When the link's owner or their affiliate network reports a sale, the amount, currency and transaction id they send.
- **Sign-ups.** If a link asks for an email before the offer, the details go to the link owner's HighLevel or beehiiv account. We keep only a hash of the email, to count the sign-up once.
- **Cookies.** A short-lived cookie on the link's domain remembers a recent visit, so a repeat visit can skip a bonus page.

Pixels and webhooks are added by the link's owner. If a bonus page loads a pixel (for example Meta, Google, TikTok or LinkedIn), that company receives what its pixel collects under its own policy.

## Who we share it with

We use other companies to run the service, each only for its job:

- **HighLevel (AI Studio)** hosts the app, its database and sign-in.
- **Cloudflare** serves the link domains and, for connected accounts, edits the DNS you ask it to.
- **HighLevel and beehiiv** receive sign-ups only when a link's owner connects them.
- The **webhook addresses** a link's owner sets receive that link's click, sign-up and sale events.

We do not sell personal information. We may disclose data when the law requires it, or to protect visitors, users or the service.

## Cookies on this site

One signed cookie keeps you signed in, and short-lived cookies are used during sign-in. The app sets no advertising cookies.

## Keeping and deleting data

Your account, links and their statistics stay until you delete them or ask us to. Write to ${contact(site)} from your account's address to get a copy of your data or have your account deleted. We do that within 30 days.

## Your rights

Wherever you live, you can ask what we hold about you, have it corrected or deleted, take a copy, or object to a use. We respond within 30 days.

## Security and children

Data is encrypted in transit and at rest with our providers, and connection tokens and keys are stored encrypted. The service is not for anyone under 13.

## Changes

We may update this policy by posting a new version here with a new date. Links also follow the [terms](/terms).`;
}

export function defaultTerms(site: SiteBrand): string {
  return `These terms cover short links, bonus pages, QR codes, pixels, postbacks and the other link tools at ${site.domain}, run by ${site.operatorName} ("we"). Creating an account, or creating or changing a link, means you agree to them.

## Your links

You are responsible for every destination, bonus page, social link, pixel, webhook and QR code on your account, including a destination that changes after you publish the link. Keep those addresses lawful, and do not hide where a link actually sends people.

## What you may not link to

You may not use the service to send people to, or to publish:

- Malware, phishing, credential theft, scams or other fraud.
- Illegal content, including sexual content involving anyone under 18.
- A destination that is disguised, cloaked or chained through another redirect so that the person who clicks, or we, cannot see where it really goes.
- Spam, or content that infringes someone else's rights.
- Threats, harassment or other abusive material.
- Anything unlawful where you or the visitor are.

## What we may do

We may review links and the pages they open. If a link points to content we consider inappropriate, malicious, deceptive or unlawful, or if your use of the service is, we may without notice:

- Change the redirect destination.
- Turn the link off, or remove a bonus page or QR code.
- Suspend or cancel your account, and refuse accounts opened to get around that.

This is not a complete list. We may act whenever a link or an account puts visitors or the service at risk, including when a destination later changes to something you did not originally set.

## Changes

We may update these terms by posting a new version on this page. Creating or changing a link after that means you accept the new version. The service is provided as available, without warranties. How we handle data is in the [privacy policy](/privacy). Questions: ${contact(site)}.`;
}
