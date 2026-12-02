import { Loader2, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import {
  type AffiliateCommissionKind,
  type AffiliateLinkRecord,
  formatAffiliateCommission,
} from "@/lib/affiliate/link-fields";
import type { AffiliateLinkInput } from "@/lib/affiliate/link-fields";
import { useSiteBrand } from "@/components/site/brand";
import type { SiteLinks } from "@/lib/site-settings";

export type AffiliateLink = AffiliateLinkRecord;

/** Program copy lives in messages under monetization.programs.<id>; the links come from /settings. */
function recommendedPrograms(links: SiteLinks) {
  return [
    {
      id: "highlevel",
      name: "HighLevel",
      domainShopHref: "",
      learnMoreHref: links.highlevel,
      joinHref: links.highlevelAffiliate,
    },
    {
      id: "beehiiv",
      name: "beehiiv",
      domainShopHref: links.domainShop,
      learnMoreHref: links.beehiiv,
      joinHref: links.beehiiv,
    },
    {
      id: "sparkloop",
      name: "SparkLoop",
      domainShopHref: "",
      learnMoreHref: "",
      joinHref: links.sparkloop,
    },
  ] as const;
}

function brandLink(href: string) {
  return (chunks: ReactNode) => (
    <a href={href} target="_blank" rel="noreferrer">
      {chunks}
    </a>
  );
}

function RecommendedPrograms() {
  const t = useTranslations("monetization.programs");
  const links = useSiteBrand().links;
  const brands = {
    highlevel: brandLink(links.highlevel),
    beehiiv: brandLink(links.beehiiv),
    sparkloop: brandLink(links.sparkloop),
  };
  return (
    <section className="space-y-2">
      <h2 className="text-2 font-semibold text-text-primary">{t("heading")}</h2>
      {recommendedPrograms(links).map((program) => (
        <article
          key={program.name}
          className="space-y-3 rounded-lg border border-border bg-background-secondary p-3"
        >
          <p className="text-3 font-semibold text-text-primary">
            <a href={program.joinHref} target="_blank" rel="noreferrer" className="text-primary">
              {program.name}
            </a>
          </p>
          <p className="text-2 text-text-primary">{t.rich(`${program.id}.pitch`, brands)}</p>
          {program.id === "beehiiv" ? (
            <p className="text-2 text-text-muted">
              {t.rich("beehiiv.detail", {
                link: (chunks) => (
                  <a
                    href={program.domainShopHref}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary"
                  >
                    {chunks}
                  </a>
                ),
              })}
            </p>
          ) : program.id === "sparkloop" ? (
            <p className="text-2 text-text-muted">{t("sparkloop.detail")}</p>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            {program.id !== "sparkloop" ? (
              <a
                href={program.learnMoreHref}
                target="_blank"
                rel="noreferrer"
                className="text-2 text-primary"
              >
                {t(`${program.id}.learnMore`)}
              </a>
            ) : null}
            <a
              href={program.joinHref}
              target="_blank"
              rel="noreferrer"
              className="rounded-md bg-primary px-3 py-1.5 text-2 font-semibold text-primary-foreground"
            >
              {t(`${program.id}.join`)}
            </a>
          </div>
        </article>
      ))}
    </section>
  );
}

/** The signed-in person's own affiliate programs. */
export function AffiliateLinksPanel(_props: { ownerScope?: boolean } = {}) {
  const t = useTranslations("monetization.links");
  const [links, setLinks] = useState<AffiliateLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [loginUrl, setLoginUrl] = useState("");
  const [description, setDescription] = useState("");
  const [commissionKind, setCommissionKind] = useState<AffiliateCommissionKind>("percent");
  const [commissionValue, setCommissionValue] = useState("");
  const [signupUrl, setSignupUrl] = useState("");
  const [tier2Kind, setTier2Kind] = useState<AffiliateCommissionKind>("percent");
  const [tier2Value, setTier2Value] = useState("");
  const [primaryPageId, setPrimaryPageId] = useState<string | undefined>();
  const [extraPages, setExtraPages] = useState<
    Array<{ key: string; id?: string; label: string; url: string }>
  >([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/affiliate-links", {
        credentials: "include",
      });
      const json = (await res.json()) as {
        links?: AffiliateLink[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || t("couldNotLoad"));
      setLinks(json.links ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("couldNotLoad"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const resetForm = () => {
    setName("");
    setUrl("");
    setLoginUrl("");
    setDescription("");
    setCommissionKind("percent");
    setCommissionValue("");
    setSignupUrl("");
    setTier2Kind("percent");
    setTier2Value("");
    setPrimaryPageId(undefined);
    setExtraPages([]);
    setEditingId(null);
  };

  const fillForm = (link: AffiliateLink) => {
    setEditingId(link.id);
    setName(link.name);
    setUrl(link.url);
    setLoginUrl(link.login_url ?? "");
    setDescription(link.description ?? "");
    setCommissionKind(link.commission_kind ?? "percent");
    setCommissionValue(link.commission_value == null ? "" : String(link.commission_value));
    setSignupUrl(link.signup_url ?? "");
    setTier2Kind(link.tier2_commission_kind ?? "percent");
    setTier2Value(link.tier2_commission_value == null ? "" : String(link.tier2_commission_value));
    const [first, ...rest] = link.pages ?? [];
    setPrimaryPageId(first?.id || undefined);
    setUrl(first?.url || link.url);
    setExtraPages(
      rest.map((page) => ({
        key: page.id || page.url,
        id: page.id || undefined,
        label: page.label,
        url: page.url,
      })),
    );
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    const input: AffiliateLinkInput = {
      name,
      url,
      loginUrl,
      description,
      commissionKind,
      commissionValue: commissionValue.trim() === "" ? null : commissionValue,
      signupUrl,
      tier2CommissionKind: tier2Kind,
      tier2CommissionValue: tier2Value.trim() === "" ? null : tier2Value,
      pages: [
        { id: primaryPageId, label: "Affiliate link", url },
        ...extraPages
          .filter((page) => page.url.trim())
          .map((page) => ({
            id: page.id,
            label: page.label.trim() || "Landing page",
            url: page.url,
          })),
      ],
    };
    try {
      {
        const res = await fetch(
          editingId ? `/api/affiliate-links/${editingId}` : "/api/affiliate-links",
          {
            method: editingId ? "PATCH" : "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
          },
        );
        const json = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(json.error || t("couldNotSave"));
      }
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("couldNotSave"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      {
        const res = await fetch(`/api/affiliate-links/${id}`, {
          method: "DELETE",
          credentials: "include",
        });
        const json = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(json.error || t("couldNotDelete"));
      }
      if (editingId === id) resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("couldNotDelete"));
    } finally {
      setBusy(false);
    }
  };

  const intro = (
    <>
      <p className="text-2 text-text-muted">{t("disclosure")}</p>
      <RecommendedPrograms />
      <h2 className="text-2 font-semibold text-text-primary pt-2">{t("heading")}</h2>
    </>
  );

  return (
    <div className="px-5 py-4 space-y-3">
      {intro}
      <p className="text-11px text-text-muted">{t("hintAccount")}</p>
      <div className="flex flex-col gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("namePlaceholder")}
          maxLength={80}
          className="rounded border border-border bg-background-secondary px-2 py-1.5 text-text-primary"
        />
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder={t("urlPlaceholder")}
          className="rounded border border-border bg-background-secondary px-2 py-1.5 text-text-primary"
        />
        <input
          type="url"
          value={loginUrl}
          onChange={(e) => setLoginUrl(e.target.value)}
          placeholder={t("loginPlaceholder")}
          className="rounded border border-border bg-background-secondary px-2 py-1.5 text-text-primary"
        />
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t("descriptionPlaceholder")}
          rows={2}
          maxLength={2000}
          className="rounded border border-border bg-background-secondary px-2 py-1.5 text-text-primary"
        />
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-border p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setCommissionKind("percent")}
              className={`px-2.5 py-1 text-1 font-medium rounded-md ${
                commissionKind === "percent"
                  ? "bg-primary text-primary-foreground"
                  : "text-text-secondary"
              }`}
            >
              %
            </button>
            <button
              type="button"
              onClick={() => setCommissionKind("amount")}
              className={`px-2.5 py-1 text-1 font-medium rounded-md ${
                commissionKind === "amount"
                  ? "bg-primary text-primary-foreground"
                  : "text-text-secondary"
              }`}
            >
              $
            </button>
          </div>
          <input
            type="number"
            min={0}
            max={commissionKind === "percent" ? 100 : undefined}
            step="0.01"
            value={commissionValue}
            onChange={(e) => setCommissionValue(e.target.value)}
            placeholder={commissionKind === "percent" ? "40" : "10"}
            className="w-28 rounded border border-border bg-background-secondary px-2 py-1.5 text-text-primary"
          />
          <span className="text-11px text-text-muted">{t("yourCommission")}</span>
        </div>
        <input
          type="url"
          value={signupUrl}
          onChange={(e) => setSignupUrl(e.target.value)}
          placeholder={t("signupPlaceholder")}
          className="rounded border border-border bg-background-secondary px-2 py-1.5 text-text-primary"
        />
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-border p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setTier2Kind("percent")}
              className={`px-2.5 py-1 text-1 font-medium rounded-md ${
                tier2Kind === "percent"
                  ? "bg-primary text-primary-foreground"
                  : "text-text-secondary"
              }`}
            >
              %
            </button>
            <button
              type="button"
              onClick={() => setTier2Kind("amount")}
              className={`px-2.5 py-1 text-1 font-medium rounded-md ${
                tier2Kind === "amount"
                  ? "bg-primary text-primary-foreground"
                  : "text-text-secondary"
              }`}
            >
              $
            </button>
          </div>
          <input
            type="number"
            min={0}
            max={tier2Kind === "percent" ? 100 : undefined}
            step="0.01"
            value={tier2Value}
            onChange={(e) => setTier2Value(e.target.value)}
            placeholder={tier2Kind === "percent" ? "10" : "5"}
            className="w-28 rounded border border-border bg-background-secondary px-2 py-1.5 text-text-primary"
          />
          <span className="text-11px text-text-muted">{t("secondTierCommission")}</span>
        </div>
        <div className="space-y-2">
          {extraPages.map((page) => (
            <div key={page.key} className="flex gap-2">
              <input
                type="text"
                value={page.label}
                onChange={(e) =>
                  setExtraPages((prev) =>
                    prev.map((item) =>
                      item.key === page.key ? { ...item, label: e.target.value } : item,
                    ),
                  )
                }
                placeholder={t("pageNamePlaceholder")}
                className="w-32 rounded border border-border bg-background-secondary px-2 py-1.5 text-text-primary"
              />
              <input
                type="url"
                value={page.url}
                onChange={(e) =>
                  setExtraPages((prev) =>
                    prev.map((item) =>
                      item.key === page.key ? { ...item, url: e.target.value } : item,
                    ),
                  )
                }
                placeholder={t("anotherPagePlaceholder")}
                className="flex-1 rounded border border-border bg-background-secondary px-2 py-1.5 text-text-primary"
              />
              <button
                type="button"
                onClick={() =>
                  setExtraPages((prev) => prev.filter((item) => item.key !== page.key))
                }
                className="text-11px text-text-muted hover:text-red-11"
              >
                {t("remove")}
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              setExtraPages((prev) => [...prev, { key: `${Date.now()}`, label: "", url: "" }])
            }
            className="self-start text-11px text-primary hover:underline"
          >
            {t("addPage")}
          </button>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy || !name.trim() || !url.trim()}
            onClick={() => void save()}
            className="text-1 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/80 disabled:opacity-50 font-medium"
          >
            {editingId ? t("save") : t("add")}
          </button>
          {editingId ? (
            <button
              type="button"
              onClick={resetForm}
              className="text-1 px-3 py-1.5 rounded-lg border border-border text-text-secondary"
            >
              {t("cancel")}
            </button>
          ) : null}
        </div>
      </div>
      {error ? <p className="text-11px text-red-11">{error}</p> : null}
      {loading ? (
        <div className="py-8 flex justify-center">
          <Loader2 size={18} className="animate-spin text-text-muted" />
        </div>
      ) : links.length === 0 ? (
        <p className="text-11px text-text-muted">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {links.map((link) => (
            <li
              key={link.id}
              className="flex items-center gap-2 rounded-lg border border-border px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="text-12px font-medium text-text-primary truncate">
                  {link.name}
                  {formatAffiliateCommission(link.commission_kind, link.commission_value) ? (
                    <span className="ml-2 text-10px font-semibold text-primary">
                      {formatAffiliateCommission(link.commission_kind, link.commission_value)}
                    </span>
                  ) : null}
                </p>
                <p className="text-10px text-text-muted truncate">{link.url}</p>
                {(link.pages?.length ?? 0) > 1 ? (
                  <p className="text-10px text-text-muted">
                    {t("landingPages", { count: link.pages.length })}
                  </p>
                ) : null}
                {link.signup_url ? (
                  <p className="text-10px text-text-muted truncate">
                    {t("signup", { url: link.signup_url })}
                  </p>
                ) : null}
                {formatAffiliateCommission(
                  link.tier2_commission_kind,
                  link.tier2_commission_value,
                ) ? (
                  <p className="text-10px text-text-muted">
                    {t("secondTier", {
                      commission:
                        formatAffiliateCommission(
                          link.tier2_commission_kind,
                          link.tier2_commission_value,
                        ) ?? "",
                    })}
                  </p>
                ) : null}
                {link.login_url ? (
                  <p className="text-10px text-text-muted truncate">
                    {t("login", { url: link.login_url })}
                  </p>
                ) : null}
                {link.description ? (
                  <p className="text-10px text-text-secondary line-clamp-2">{link.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label={t("edit", { name: link.name })}
                onClick={() => fillForm(link)}
                className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-background-elevated"
              >
                <Pencil size={13} />
              </button>
              <button
                type="button"
                aria-label={t("delete", { name: link.name })}
                disabled={busy}
                onClick={() => void remove(link.id)}
                className="p-1.5 rounded-lg text-text-muted hover:text-red-11 hover:bg-background-elevated disabled:opacity-50"
              >
                <Trash2 size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
