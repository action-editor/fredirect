import { redirect } from "@tanstack/react-router";
import { createServerFn, useServerFn } from "@tanstack/react-start";
import { type ChangeEvent, type ReactNode, useState } from "react";
import { SiteMark } from "@/components/site/brand";
import { getSessionOwner } from "@/lib/auth/session";
import { defaultPrivacy, defaultTerms } from "@/lib/legal-defaults";
import {
  DEFAULT_ACCENT,
  DEFAULT_LINKS,
  DEFAULT_SITE_NAME,
  LINK_LABELS,
  type SiteLinks,
  type StoredSiteSettings,
  siteBrand,
} from "@/lib/site-settings";
import { getStoredSiteSettings, saveSiteSettings } from "@/lib/site-settings.server";
import { SITE_DOMAIN } from "@/site.config";

/**
 * /settings: the site's branding, recommended links and legal text, for its
 * admins (ADMIN_EMAILS) only. Everyone else is sent to /app.
 *
 * English only: the page is for whoever runs the site.
 */

export const loadSiteSettings = createServerFn({ method: "GET" }).handler(async () => {
  const owner = await getSessionOwner();
  if (!owner) throw redirect({ href: "/app" });
  return { stored: await getStoredSiteSettings() };
});

const saveSettings = createServerFn({ method: "POST" })
  .validator((data: unknown) => data)
  .handler(async ({ data }) => {
    const owner = await getSessionOwner();
    if (!owner)
      return { ok: false as const, error: "Only the site's admins can change these settings." };
    try {
      await saveSiteSettings(data, owner.internalUserId);
      return { ok: true as const };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : "Could not save" };
    }
  });

const LOGO_MAX_BYTES = 200 * 1024;

const input =
  "w-full rounded-lg border border-gray-6 bg-gray-2 px-3 py-2 text-3 text-gray-12 placeholder:text-gray-9 focus-visible:outline-2 focus-visible:outline-sky-11";
const button =
  "rounded-lg border border-gray-6 px-3 py-1.5 text-2 font-semibold text-gray-12 hover:bg-gray-3";

type Form = {
  siteName: string;
  logoUrl: string;
  accentColor: string;
  supportEmail: string;
  operatorName: string;
  links: Record<keyof SiteLinks, string>;
  privacy: string;
  terms: string;
};

function toForm(stored: StoredSiteSettings): Form {
  const links = {} as Record<keyof SiteLinks, string>;
  for (const key of Object.keys(DEFAULT_LINKS) as (keyof SiteLinks)[])
    links[key] = stored.links?.[key] ?? "";
  return {
    siteName: stored.siteName ?? "",
    logoUrl: stored.logoUrl ?? "",
    accentColor: stored.accentColor ?? "",
    supportEmail: stored.supportEmail ?? "",
    operatorName: stored.operatorName ?? "",
    links,
    privacy: stored.privacy ?? "",
    terms: stored.terms ?? "",
  };
}

/** A labelled control. `group` when it holds more than one control (a div, not a label). */
function Field({
  label,
  hint,
  group = false,
  children,
}: {
  label: string;
  hint?: ReactNode;
  group?: boolean;
  children: ReactNode;
}) {
  const Tag = group ? "div" : "label";
  return (
    <Tag className="block space-y-1.5">
      <span className="block text-2 font-semibold text-gray-12">{label}</span>
      {children}
      {hint ? <span className="block text-2 text-gray-11">{hint}</span> : null}
    </Tag>
  );
}

function Section({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-xl border border-gray-6 bg-gray-2/40 p-5">
      <div>
        <h2 className="text-5 font-bold">{title}</h2>
        {intro ? <p className="mt-1 text-2 text-gray-11">{intro}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function SiteSettingsPage({ stored }: { stored: StoredSiteSettings }) {
  const save = useServerFn(saveSettings);
  const [form, setForm] = useState<Form>(() => toForm(stored));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setSaved(false);
    setForm((f) => ({ ...f, [key]: value }));
  };
  const setLink = (key: keyof SiteLinks, value: string) =>
    set("links", { ...form.links, [key]: value });

  // What the built-in legal text would say with the details typed so far.
  const preview = siteBrand({
    siteName: form.siteName.trim() || undefined,
    supportEmail: form.supportEmail.trim() || undefined,
    operatorName: form.operatorName.trim() || undefined,
  });

  const onLogoFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > LOGO_MAX_BYTES) {
      setError(
        "That image is larger than 200 KB. Use a smaller file, or paste an image address instead.",
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setError(null);
      set("logoUrl", String(reader.result ?? ""));
    };
    reader.readAsDataURL(file);
  };

  const onSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const result = await save({ data: form });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(true);
      // The name, logo and colour are read once per visit: load again to see them.
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const accent = form.accentColor || DEFAULT_ACCENT;

  return (
    <div className="min-h-screen bg-gray-1 text-gray-12">
      <header className="border-b border-gray-6">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <a href="/" className="font-extrabold tracking-tight text-4">
            <SiteMark />
          </a>
          <a href="/app" className="text-2 font-semibold text-gray-11">
            Back to links
          </a>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        <div>
          <h1 className="text-7 font-extrabold tracking-tight">Site settings</h1>
          <p className="mt-1 text-gray-11">
            Only admins (the addresses in the ADMIN_EMAILS secret) see this page. Anything left
            empty uses the default. Changes can take up to a minute to show everywhere.
          </p>
        </div>

        <Section title="Brand">
          <Field
            label="Site name"
            hint={`Shown in the header, page titles and messages. Default: ${DEFAULT_SITE_NAME}`}
          >
            <input
              className={input}
              value={form.siteName}
              placeholder={DEFAULT_SITE_NAME}
              maxLength={60}
              onChange={(e) => set("siteName", e.target.value)}
            />
          </Field>
          <Field
            group
            label="Logo"
            hint="An image address (https://…), or upload a PNG, JPEG, WebP, GIF or SVG under 200 KB. It is also the browser tab icon."
          >
            <div className="flex flex-wrap items-center gap-3">
              <input
                aria-label="Logo address"
                className={`${input} flex-1 min-w-60`}
                value={form.logoUrl.startsWith("data:") ? "(uploaded image)" : form.logoUrl}
                readOnly={form.logoUrl.startsWith("data:")}
                placeholder="https://example.com/logo.png"
                onChange={(e) => set("logoUrl", e.target.value)}
              />
              <label className={`${button} cursor-pointer`}>
                Upload
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  className="sr-only"
                  onChange={onLogoFile}
                />
              </label>
              {form.logoUrl ? (
                <button type="button" className={button} onClick={() => set("logoUrl", "")}>
                  Remove
                </button>
              ) : null}
            </div>
          </Field>
          {form.logoUrl ? (
            <div className="flex items-center gap-3 rounded-lg border border-gray-6 bg-gray-1 p-3">
              <img src={form.logoUrl} alt="Logo preview" className="h-10 w-auto" />
              <span className="font-extrabold">{form.siteName || DEFAULT_SITE_NAME}</span>
            </div>
          ) : null}
          <Field
            group
            label="Accent color"
            hint="Used for buttons, links and highlights. Buttons have black text, so a light color reads best."
          >
            <div className="flex items-center gap-3">
              <input
                type="color"
                aria-label="Pick the accent color"
                className="h-10 w-14 rounded border border-gray-6 bg-gray-2"
                value={accent}
                onChange={(e) => set("accentColor", e.target.value)}
              />
              <input
                aria-label="Accent color as hex"
                className={`${input} w-36`}
                value={form.accentColor}
                placeholder={DEFAULT_ACCENT}
                maxLength={7}
                onChange={(e) => set("accentColor", e.target.value)}
              />
              <span
                className="rounded-lg px-3 py-1.5 text-2 font-bold text-black"
                style={{ background: accent }}
              >
                Start free
              </span>
              {form.accentColor ? (
                <button type="button" className={button} onClick={() => set("accentColor", "")}>
                  Default
                </button>
              ) : null}
            </div>
          </Field>
        </Section>

        <Section
          title="Recommended links"
          intro={
            <>
              The app and home page recommend these services. The defaults are this project's
              affiliate links; put your own here to earn the referrals. Want a HighLevel affiliate
              link of your own?{" "}
              <a
                className="text-sky-11 font-semibold"
                href={DEFAULT_LINKS.highlevelAffiliate}
                target="_blank"
                rel="noreferrer"
              >
                Join HighLevel's affiliate program
              </a>{" "}
              (this is our affiliate link for the program).
            </>
          }
        >
          {(Object.keys(DEFAULT_LINKS) as (keyof SiteLinks)[]).map((key) => (
            <Field key={key} label={LINK_LABELS[key]}>
              <input
                className={input}
                value={form.links[key]}
                placeholder={DEFAULT_LINKS[key]}
                onChange={(e) => setLink(key, e.target.value)}
              />
            </Field>
          ))}
        </Section>

        <Section
          title="Privacy policy and terms"
          intro={
            <>
              Who runs the site and how to reach you fill in the built-in{" "}
              <a className="text-sky-11" href="/privacy" target="_blank" rel="noreferrer">
                privacy policy
              </a>{" "}
              and{" "}
              <a className="text-sky-11" href="/terms" target="_blank" rel="noreferrer">
                terms
              </a>
              . Or write your own below. They are not legal advice: check them with someone who can
              give it.
            </>
          }
        >
          <Field
            label="Who runs the site"
            hint={`The person or company that is "we". Default: the operator of ${SITE_DOMAIN}`}
          >
            <input
              className={input}
              value={form.operatorName}
              placeholder={`Example LLC`}
              maxLength={120}
              onChange={(e) => set("operatorName", e.target.value)}
            />
          </Field>
          <Field label="Support email" hint="Where privacy requests and questions go.">
            <input
              className={input}
              type="email"
              value={form.supportEmail}
              placeholder={`support@${SITE_DOMAIN}`}
              onChange={(e) => set("supportEmail", e.target.value)}
            />
          </Field>
          {(["privacy", "terms"] as const).map((kind) => (
            <Field
              group
              key={kind}
              label={kind === "privacy" ? "Your privacy policy" : "Your terms"}
              hint="Empty uses the built-in text. Write in Markdown: # and ## headings, - lists, **bold**, [links](https://…)."
            >
              <textarea
                aria-label={kind === "privacy" ? "Your privacy policy" : "Your terms"}
                className={`${input} min-h-48 font-mono text-2`}
                value={form[kind]}
                onChange={(e) => set(kind, e.target.value)}
              />
              <span className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={button}
                  onClick={() =>
                    set(kind, kind === "privacy" ? defaultPrivacy(preview) : defaultTerms(preview))
                  }
                >
                  Start from the built-in text
                </button>
                {form[kind] ? (
                  <button type="button" className={button} onClick={() => set(kind, "")}>
                    Use the built-in text
                  </button>
                ) : null}
              </span>
            </Field>
          ))}
        </Section>

        <div className="flex items-center gap-4 pb-12">
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="rounded-xl bg-sky-9 px-5 py-2.5 font-bold text-black disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save"}
          </button>
          {error ? (
            <p role="alert" className="text-2 text-red-11">
              {error}
            </p>
          ) : saved ? (
            <p className="text-2 text-gray-11">Saved.</p>
          ) : null}
        </div>
      </main>
    </div>
  );
}
