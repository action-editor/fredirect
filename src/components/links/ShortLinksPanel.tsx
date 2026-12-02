import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { FREDIRECT_POSTBACK_ORIGIN } from "@/lib/sites/fredirect-host";
import { FORWARD_HOST, LINK_ZONE } from "@/site.config";
import { Link2 } from "lucide-react";
import { useTranslations } from "use-intl";

import { translateDomainError } from "@/lib/short-links/domain-error-keys";
import { type ExpireUnit, expiresAtFromSpan } from "@/lib/short-links/expiry";
import { DEFAULT_PAGE_THEME, PAGE_FONTS, type PageTheme } from "@/lib/short-links/page-theme";
import { qrImageUrl, qrTarget } from "@/lib/short-links/qr";
import { SOCIAL_PLATFORMS, type SocialPlatform, type SocialStyle } from "@/lib/short-links/social";

import { ConfirmRemoveButton, RemovalUndoBar, useUndoableRemoval } from "./collaborator-removal";
import { useSiteBrand } from "@/components/site/brand";

type PixelProvider =
  "meta" | "ga4" | "google_ads" | "tiktok" | "linkedin" | "x" | "pinterest" | "snapchat" | "reddit";

const DEVICE_NAMES = ["mobile", "tablet", "desktop", "agent"] as const;
type DeviceName = (typeof DEVICE_NAMES)[number];

function ProductLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="text-primary">
      {children}
    </a>
  );
}

type Card = {
  key: string;
  id?: string;
  kind: "text" | "link";
  title: string;
  body: string;
  url: string;
  imageUrl: string;
  videoUrl: string;
  openIn: "page" | "tab" | "iframe";
  frameNote: string;
};

type LinkView = {
  id: string;
  domainId: string;
  hostname: string;
  slug: string;
  publicUrl: string;
  destinationUrl: string;
  mode: "redirect" | "bonus";
  title: string | null;
  intro: string | null;
  disclosure: string | null;
  shareImageUrl: string | null;
  affiliateLinkId?: string | null;
  enabled: boolean;
  expiresAt: string | null;
  expiredDestinationUrl?: string | null;
  visitTtl?: { amount: number; unit: ExpireUnit } | null;
  webhooks?: {
    all: string | null;
    mobile: string | null;
    tablet: string | null;
    desktop: string | null;
    agent: string | null;
    conversion: string | null;
    subscription: string | null;
  };
  passwordSet: boolean;
  optIn?: {
    mode: "off" | "form" | "embed";
    provider: "highlevel" | "beehiiv" | null;
    targetId: string | null;
    fields: string[];
    embedUrl: string | null;
    sparkloopId?: string | null;
    sparkloopUrl?: string | null;
  };
  pageTheme?: PageTheme | null;
  postbackUrl: string;
  devices: Array<{
    device: DeviceName;
    destinationUrl: string;
    expiresAt: string | null;
    visitExpiresAt?: string | null;
    visitTtl?: { amount: number; unit: ExpireUnit } | null;
  }>;
  items: Array<{
    id: string;
    kind: "text" | "link";
    title: string;
    body: string | null;
    url: string | null;
    imageUrl: string | null;
    videoUrl: string | null;
    openIn: "page" | "tab" | "iframe" | null;
  }>;
  pixels: Array<{
    provider: PixelProvider;
    pixelId: string;
    label: string | null;
  }>;
  socialStyle?: SocialStyle;
  socials?: Array<{
    platform: SocialPlatform;
    url: string;
    name: string | null;
    imageUrl: string | null;
  }>;
  qrTarget?: string;
  qrImageUrl?: string;
  canShare?: boolean;
  traffic?: { clicks: number; conversions: number; amount: number };
};

type DomainRow = {
  id: string;
  hostname: string;
  kind: string;
  status: string;
  owned?: boolean;
  canEdit?: boolean;
  canManage?: boolean;
  verification?: Array<{ type: string; name: string; value: string }>;
};

type Program = {
  id: string;
  name: string;
  blurb: string | null;
  commission_text: string | null;
  signup_url: string;
  offer_url: string | null;
  tier_note: string | null;
};

type AffiliateOpt = {
  id: string;
  name: string;
  url: string;
  signupUrl: string | null;
  pages: Array<{ id: string; label: string; url: string }>;
};

const inputClass =
  "rounded-md border border-border bg-background px-3 py-2 text-2 text-text-primary w-full";

type AccessMember = {
  userId: string;
  email: string | null;
  name: string | null;
  role: string;
};

function personLabel(member: AccessMember, fallback: string) {
  if (member.name && member.email) return `${member.name} (${member.email})`;
  return member.name || member.email || fallback;
}

type PendingInvite = {
  id: string;
  role: string;
  createdAt: string;
};

type AccessZone = {
  zoneId: string;
  apex: string;
  shares: AccessMember[];
  pendingInvites?: PendingInvite[];
};

type AccessAccount = {
  id: string;
  accountName: string | null;
  shares: AccessMember[];
  pendingInvites?: PendingInvite[];
  zones: AccessZone[];
};

type DomainShareList = {
  domainId: string;
  shares: AccessMember[];
  pendingInvites?: PendingInvite[];
};

type LinkShareList = {
  linkId: string;
  shares: AccessMember[];
};

type PendingLinkInvites = {
  linkId: string;
  invites: PendingInvite[];
};

type SharedZone = {
  zoneId: string;
  apex: string;
  role: "manager" | "editor";
};

function hostUnderApex(hostname: string, apex: string) {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  const zone = apex.trim().toLowerCase().replace(/\.$/, "");
  return host === zone || host.endsWith(`.${zone}`);
}

function hostnameFromLabel(label: string, apex: string) {
  const raw = label.trim().toLowerCase().replace(/\.$/, "");
  const zone = apex.trim().toLowerCase().replace(/\.$/, "");
  if (!raw || /[\s/]/.test(raw)) return "";
  if (raw === zone || raw.endsWith(`.${zone}`)) return raw;
  return `${raw}.${zone}`;
}

function MemberList({
  title,
  empty,
  members,
  onRole,
  onRemove,
}: {
  title: string;
  empty: string;
  members: AccessMember[];
  onRole?: (userId: string, role: string) => void;
  onRemove: (userId: string) => void | Promise<void>;
}) {
  const t = useTranslations("shortLinks");
  const removal = useUndoableRemoval();
  const label = (member: AccessMember) => personLabel(member, t("members.acceptedInvite"));
  const shown = members.filter((m) => !removal.isPending(`member:${m.userId}`));
  return (
    <div className="space-y-2">
      <p className="text-2 font-medium text-text-primary">{title}</p>
      <RemovalUndoBar
        removal={removal}
        className="flex items-center justify-between gap-2 rounded-md border border-border px-2 py-1 text-2 text-text-primary"
      />
      {shown.length === 0 && removal.pending.length === 0 ? (
        <p className="text-2 text-text-muted">{empty}</p>
      ) : (
        shown.map((member) => (
          <div key={member.userId} className="flex flex-wrap items-center gap-2 text-2">
            <span className="text-text-primary">{label(member)}</span>
            {onRole ? (
              <select
                className={`${inputClass} w-auto`}
                value={member.role === "editor" ? "editor" : "manager"}
                onChange={(e) => onRole(member.userId, e.target.value)}
              >
                <option value="manager">{t("members.manageExisting")}</option>
                <option value="editor">{t("members.manageAndCreate")}</option>
              </select>
            ) : null}
            <ConfirmRemoveButton
              title={t("members.removeNamed", { name: label(member) })}
              className="rounded-md border border-border px-2 py-1 text-2 text-text-primary"
              promptClassName="text-2 text-text-muted"
              confirmClassName="rounded-md bg-red-9 px-2 py-1 text-2 text-white hover:bg-red-10"
              cancelClassName="rounded-md px-2 py-1 text-2 text-text-muted hover:text-text-primary"
              onConfirm={() =>
                removal.schedule(`member:${member.userId}`, label(member), async () => {
                  await onRemove(member.userId);
                })
              }
            >
              {t("members.remove")}
            </ConfirmRemoveButton>
          </div>
        ))
      )}
    </div>
  );
}

function PendingInvites({
  invites,
  onRevoke,
}: {
  invites: PendingInvite[];
  onRevoke: (inviteId: string) => void | Promise<void>;
}) {
  const t = useTranslations("shortLinks");
  const removal = useUndoableRemoval();
  const shown = invites.filter((i) => !removal.isPending(`invite:${i.id}`));
  if (invites.length === 0 && removal.pending.length === 0) return null;
  return (
    <div className="space-y-1">
      <RemovalUndoBar
        removal={removal}
        className="flex items-center justify-between gap-2 rounded-md border border-border px-2 py-1 text-2 text-text-primary"
      />
      {shown.map((invite) => (
        <div key={invite.id} className="flex flex-wrap items-center gap-2 text-2">
          <span className="text-text-secondary">
            {invite.role === "editor"
              ? t("pending.notAcceptedEditor")
              : t("pending.notAcceptedManager")}
          </span>
          <ConfirmRemoveButton
            title={t("pending.revokeTitle")}
            prompt={t("pending.revokePrompt")}
            confirmText={t("pending.revoke")}
            className="text-2 text-text-secondary"
            promptClassName="text-2 text-text-muted"
            confirmClassName="rounded-md bg-red-9 px-2 py-1 text-2 text-white hover:bg-red-10"
            cancelClassName="rounded-md px-2 py-1 text-2 text-text-muted hover:text-text-primary"
            onConfirm={() =>
              removal.schedule(`invite:${invite.id}`, t("pending.theInviteLink"), async () => {
                await onRevoke(invite.id);
              })
            }
          >
            {t("pending.revoke")}
          </ConfirmRemoveButton>
        </div>
      ))}
    </div>
  );
}

function LinkInvite({
  linkId,
  members,
  pending,
  mint,
  onRemove,
  onRevoke,
}: {
  linkId: string;
  members: AccessMember[];
  pending: PendingInvite[];
  mint: (path: string) => Promise<string | null>;
  onRemove: (userId: string) => Promise<void>;
  onRevoke: (inviteId: string) => Promise<void>;
}) {
  const t = useTranslations("shortLinks");
  const [url, setUrl] = useState("");
  return (
    <div className="space-y-2 pt-1">
      <p className="text-2 font-medium text-text-primary">{t("linkInvite.title")}</p>
      <p className="text-2 text-text-muted">{t("linkInvite.detail")}</p>
      <button
        type="button"
        className="rounded-md border border-border px-3 py-2 text-2 text-text-primary"
        onClick={() =>
          void mint(`/api/v1/links/${linkId}/invites`).then((next) => {
            if (next) setUrl(next);
          })
        }
      >
        {t("linkInvite.create")}
      </button>
      {url ? (
        <input
          className={inputClass}
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
        />
      ) : null}
      <MemberList
        title={t("linkInvite.people")}
        empty={t("linkInvite.empty")}
        members={members}
        onRemove={(userId) => void onRemove(userId)}
      />
      <PendingInvites invites={pending} onRevoke={(id) => void onRevoke(id)} />
    </div>
  );
}

function InviteLinks({
  mint,
  title,
  managerDetail,
  editorDetail,
  managerLabel,
  editorLabel,
}: {
  mint: (role: "manager" | "editor") => Promise<string | null>;
  title: string;
  managerDetail: string;
  editorDetail: string;
  managerLabel?: string;
  editorLabel?: string;
}) {
  const t = useTranslations("shortLinks");
  const [role, setRole] = useState<"manager" | "editor">("manager");
  const [urls, setUrls] = useState<Partial<Record<"manager" | "editor", string>>>({});
  const [busy, setBusy] = useState(false);
  const url = urls[role] ?? "";
  const create = async () => {
    if (urls[role] || busy) return;
    setBusy(true);
    const minted = await mint(role);
    if (minted) {
      setUrls((rows) => ({ ...rows, [role]: minted }));
      try {
        await navigator.clipboard.writeText(minted);
      } catch {
        /* The field stays selectable when clipboard access is blocked. */
      }
    }
    setBusy(false);
  };
  return (
    <div className="space-y-2">
      <p className="text-2 font-medium text-text-primary">{title}</p>
      <div className="flex flex-wrap items-center gap-2" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={role === "manager"}
          className={`rounded-md px-3 py-1.5 text-2 ${
            role === "manager"
              ? "bg-primary text-primary-foreground"
              : "border border-border text-text-primary"
          }`}
          onClick={() => setRole("manager")}
        >
          {managerLabel ?? t("members.manageExisting")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={role === "editor"}
          className={`rounded-md px-3 py-1.5 text-2 ${
            role === "editor"
              ? "bg-primary text-primary-foreground"
              : "border border-border text-text-primary"
          }`}
          onClick={() => setRole("editor")}
        >
          {editorLabel ?? t("members.manageAndCreate")}
        </button>
        {url ? (
          <input
            className={`${inputClass} min-w-[16rem] flex-1`}
            readOnly
            value={url}
            aria-label={t("inviteLinks.inviteLink")}
          />
        ) : (
          <button
            type="button"
            className="text-2 text-primary"
            disabled={busy}
            onClick={() => void create()}
          >
            {busy ? t("inviteLinks.creating") : t("inviteLinks.create")}
          </button>
        )}
      </div>
      <p className="text-2 text-text-muted">{role === "manager" ? managerDetail : editorDetail}</p>
    </div>
  );
}

function PanelSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-background-secondary/40 p-5 space-y-4">
      <div className="space-y-1 border-b border-border pb-3">
        <h2 className="text-4 font-semibold text-text-primary">{title}</h2>
        {hint ? <p className="text-2 text-text-muted">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}
const PIXELS: Array<{ id: PixelProvider; label: string }> = [
  { id: "meta", label: "Meta" },
  { id: "ga4", label: "GA4" },
  { id: "google_ads", label: "Google Ads" },
  { id: "tiktok", label: "TikTok" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "x", label: "X" },
  { id: "pinterest", label: "Pinterest" },
  { id: "snapchat", label: "Snapchat" },
  { id: "reddit", label: "Reddit" },
];

const RAW_KEYS_STORAGE = "ec_mcp_raw_keys";
const MCP_ORIGIN = `${FREDIRECT_POSTBACK_ORIGIN}/api/mcp`;
const MCP_CONNECTORS = [
  {
    id: "claude",
    label: "Claude",
    href: "https://claude.ai/new?modal=add-custom-connector#settings/customize-connectors",
  },
  {
    id: "chatgpt",
    label: "ChatGPT",
    href: "https://chatgpt.com/plugins#settings/Connectors?create-connector=true&redirectAfter=%2Fplugins",
  },
  {
    id: "gemini",
    label: "Gemini",
    href: "https://gemini.google.com/u/6/apps",
  },
] as const;

type DeviceExpire = {
  on: boolean;
  mode: "after" | "on";
  amount: string;
  unit: ExpireUnit;
  at: string;
};

type DeviceDraft = {
  url: string;
  expiresAt: string;
  limitMode: "date" | "span";
  amount: string;
  unit: ExpireUnit;
};

function blankDeviceDraft(): DeviceDraft {
  return {
    url: "",
    expiresAt: "",
    limitMode: "date",
    amount: "7",
    unit: "days",
  };
}

function blankDevices(): Record<DeviceName, DeviceDraft> {
  return {
    mobile: blankDeviceDraft(),
    tablet: blankDeviceDraft(),
    desktop: blankDeviceDraft(),
    agent: blankDeviceDraft(),
  };
}

function blankDeviceExpire(): Record<DeviceName, DeviceExpire> {
  const row = (): DeviceExpire => ({
    on: false,
    mode: "after",
    amount: "7",
    unit: "days",
    at: "",
  });
  return {
    mobile: row(),
    tablet: row(),
    desktop: row(),
    agent: row(),
  };
}

function resolveExpireChoice(
  choice: Pick<DeviceExpire, "mode" | "amount" | "unit" | "at">,
): string | null {
  if (choice.mode === "after")
    return expiresAtFromSpan(Date.now(), Number(choice.amount), choice.unit);
  if (!choice.at) return null;
  const at = new Date(choice.at).toISOString();
  return Number.isFinite(Date.parse(at)) ? at : null;
}

type ApiTokenRecord = {
  id: string;
  name: string;
  key_prefix: string;
  last_used_at: string | null;
  created_at: string;
};

function readStoredRawKeys(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RAW_KEYS_STORAGE) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeStoredRawKeys(map: Record<string, string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RAW_KEYS_STORAGE, JSON.stringify(map));
  } catch {
    // Copy still works for the value held in memory.
  }
}

function AccountTokenSection({
  initialApiToken,
}: {
  initialApiToken: { id: string; key: string } | null;
}) {
  const [keys, setKeys] = useState<ApiTokenRecord[] | null>(null);
  const [rawKeys, setRawKeys] = useState<Record<string, string>>(() => {
    const stored = readStoredRawKeys();
    if (initialApiToken) stored[initialApiToken.id] = initialApiToken.key;
    return stored;
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const t = useTranslations("shortLinks");

  const remember = (id: string, key: string, list: ApiTokenRecord[]) => {
    const next = { ...readStoredRawKeys(), [id]: key };
    const live = new Set(list.map((row) => row.id));
    for (const storedId of Object.keys(next)) {
      if (!live.has(storedId)) delete next[storedId];
    }
    writeStoredRawKeys(next);
    setRawKeys(next);
  };

  useEffect(() => {
    if (!initialApiToken) return;
    const stored = readStoredRawKeys();
    stored[initialApiToken.id] = initialApiToken.key;
    writeStoredRawKeys(stored);
  }, [initialApiToken]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const res = await fetch("/api/api-keys", { credentials: "include" });
      if (!res.ok) throw new Error(t("token.loadErrorStatus", { status: res.status }));
      const data = (await res.json()) as { keys?: ApiTokenRecord[] };
      const list = data.keys ?? [];
      if (cancelled) return;
      setKeys(list);
      const stored = readStoredRawKeys();
      if (initialApiToken) stored[initialApiToken.id] = initialApiToken.key;
      const live = new Set(list.map((row) => row.id));
      for (const storedId of Object.keys(stored)) {
        if (!live.has(storedId)) delete stored[storedId];
      }
      writeStoredRawKeys(stored);
      setRawKeys(stored);
    };
    load().catch((err: unknown) => {
      if (!cancelled) {
        setError(err instanceof Error ? err.message : t("token.loadError"));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialApiToken, t]);

  const createToken = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/api-keys", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "f(Redirect)" }),
      });
      const json = (await res.json()) as {
        key?: string;
        record?: ApiTokenRecord;
        error?: string;
      };
      if (!res.ok || !json.key || !json.record) {
        throw new Error(json.error || t("token.createError"));
      }
      const list = [json.record, ...(keys ?? [])];
      setKeys(list);
      remember(json.record.id, json.key, list);
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("token.createError"));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/api-keys?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error(t("token.revokeError"));
      const list = (keys ?? []).filter((row) => row.id !== id);
      setKeys(list);
      const next = { ...readStoredRawKeys() };
      delete next[id];
      const live = new Set(list.map((row) => row.id));
      for (const storedId of Object.keys(next)) {
        if (!live.has(storedId)) delete next[storedId];
      }
      writeStoredRawKeys(next);
      setRawKeys(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("token.revokeError"));
    } finally {
      setBusy(false);
    }
  };

  const shown =
    (keys ?? []).find((row) => rawKeys[row.id]) ??
    (initialApiToken && rawKeys[initialApiToken.id] ? { id: initialApiToken.id } : null);
  const shownRaw = shown ? rawKeys[shown.id] : null;

  return (
    <PanelSection
      title={t("token.title")}
      hint={t("token.hint", { origin: FREDIRECT_POSTBACK_ORIGIN })}
    >
      <div className="space-y-3">
        {error ? <p className="text-2 text-red-11">{error}</p> : null}
        {shownRaw ? (
          <div className="space-y-2">
            <code className="block text-2 break-all text-text-primary">{shownRaw}</code>
            <div className="flex gap-2 text-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(shownRaw).then(() => {
                    setCopied(true);
                  });
                }}
              >
                {copied ? t("token.copied") : t("token.copy")}
              </button>
              <button type="button" disabled={busy} onClick={() => shown && void revoke(shown.id)}>
                {t("token.revoke")}
              </button>
            </div>
            <McpConnectors rawKey={shownRaw} />
          </div>
        ) : keys && keys.length > 0 ? (
          <div className="space-y-2">
            <p className="text-2 text-text-muted break-all">
              {t("token.exists", { prefix: keys[0]?.key_prefix ?? "" })}
            </p>
            <button
              type="button"
              className="text-2"
              disabled={busy}
              onClick={() => void createToken()}
            >
              {t("token.createNew")}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-2 text-text-muted">{keys ? t("token.none") : t("token.loading")}</p>
            {keys || error ? (
              <button
                type="button"
                className="text-2"
                disabled={busy}
                onClick={() => void createToken()}
              >
                {t("token.create")}
              </button>
            ) : null}
          </div>
        )}
      </div>
    </PanelSection>
  );
}

function McpConnectors({ rawKey }: { rawKey: string }) {
  const connectUrl = `${MCP_ORIGIN}?key=${encodeURIComponent(rawKey)}`;
  const t = useTranslations("shortLinks");
  const [copied, setCopied] = useState<string | null>(null);
  const copyAndOpen = (id: string, href: string) => {
    void navigator.clipboard.writeText(connectUrl).then(() => {
      setCopied(id);
      window.open(href, "_blank", "noopener,noreferrer");
    });
  };
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <p className="text-3 font-medium text-text-primary">{t("mcp.title")}</p>
      <p className="text-2 text-text-muted">{t("mcp.body")}</p>
      <code className="block text-2 break-all text-text-primary">{connectUrl}</code>
      <div className="flex flex-wrap gap-2">
        {MCP_CONNECTORS.map((client) => (
          <button
            key={client.id}
            type="button"
            className="rounded-md border border-border px-3 py-2 text-2 text-text-primary"
            onClick={() => copyAndOpen(client.id, client.href)}
          >
            {copied === client.id ? t("mcp.copied", { client: client.label }) : client.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function localStamp(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ShortLinksPanel({
  accountSession = false,
  initialApiToken = null,
}: {
  /** Signed-in account on fredirect.com: the f(Redirect) terms and token flow. */
  accountSession?: boolean;
  /** Raw token minted on this page load. Shown once, then kept in this browser. */
  initialApiToken?: { id: string; key: string } | null;
}) {
  const t = useTranslations("shortLinks");
  const tDomainError = useTranslations("appPages.domainErrors");
  // Recommended sign-up links, set by the site's admins on /settings.
  const siteLinks = useSiteBrand().links;
  const DOMAIN_SHOP_URL = siteLinks.domainShop;
  const HIGHLEVEL_URL = siteLinks.highlevel;
  const BEEHIIV_URL = siteLinks.beehiiv;
  const SPARKLOOP_URL = siteLinks.sparkloop;
  const ready = true;
  const [links, setLinks] = useState<LinkView[]>([]);
  const [domains, setDomains] = useState<DomainRow[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [affiliates, setAffiliates] = useState<AffiliateOpt[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [composer, setComposer] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const seededEmpty = useRef(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [domainId, setDomainId] = useState("");
  const [slug, setSlug] = useState("");
  const [destinationUrl, setDestinationUrl] = useState("");
  const [affiliateId, setAffiliateId] = useState("");
  const [affiliatePageId, setAffiliatePageId] = useState("");
  const [frameNote, setFrameNote] = useState("");
  const [mode, setMode] = useState<"redirect" | "bonus">("redirect");
  const [enabled, setEnabled] = useState(true);
  const [title, setTitle] = useState("");
  const [intro, setIntro] = useState("");
  const [disclosure, setDisclosure] = useState("");
  const [shareImageUrl, setShareImageUrl] = useState("");
  const [password, setPassword] = useState("");
  const [optInOn, setOptInOn] = useState(false);
  const [optInKind, setOptInKind] = useState<"form" | "embed">("form");
  const [optInProvider, setOptInProvider] = useState<"highlevel" | "beehiiv">("highlevel");
  const [optInTarget, setOptInTarget] = useState("");
  const [optInFields, setOptInFields] = useState<string[]>(["email"]);
  const [styleOn, setStyleOn] = useState(false);
  const [styleSource, setStyleSource] = useState("");
  const [pageTheme, setPageTheme] = useState<PageTheme>(DEFAULT_PAGE_THEME);
  const [brandGuides, setBrandGuides] = useState<
    Array<{ id: string; name: string; theme: PageTheme }>
  >([]);
  const [optInEmbed, setOptInEmbed] = useState("");
  const [sparkloopScript, setSparkloopScript] = useState("");
  const [sparkloopUrl, setSparkloopUrl] = useState("");
  const [socialStyle, setSocialStyle] = useState<SocialStyle>("logos");
  const [socials, setSocials] = useState<
    Array<{
      key: string;
      platform: SocialPlatform;
      url: string;
      name: string;
      imageUrl: string;
    }>
  >([]);
  const [qrOpen, setQrOpen] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsChecked, setTermsChecked] = useState(false);
  const [optInCustom, setOptInCustom] = useState<Array<{ id: string; label: string }>>([]);
  const [audience, setAudience] = useState<{
    highlevel: { locations: Array<{ id: string; name: string }> };
    beehiiv: {
      connected: boolean;
      publications: Array<{ id: string; name: string }>;
    };
  } | null>(null);
  const [beehiivKey, setBeehiivKey] = useState("");
  const [hlToken, setHlToken] = useState("");
  const [hlLocation, setHlLocation] = useState("");
  const [expires, setExpires] = useState(false);
  const [expireScope, setExpireScope] = useState<"all" | "device">("all");
  const [expireMode, setExpireMode] = useState<"after" | "on">("after");
  const [expireAmount, setExpireAmount] = useState("7");
  const [expireUnit, setExpireUnit] = useState<ExpireUnit>("days");
  const [expiresAt, setExpiresAt] = useState("");
  const [expiredUrl, setExpiredUrl] = useState("");
  const [perDevice, setPerDevice] = useState(false);
  const [deviceLimit, setDeviceLimit] = useState<Record<DeviceName, boolean>>({
    mobile: false,
    tablet: false,
    desktop: false,
    agent: false,
  });
  const [deviceExpire, setDeviceExpire] = useState(blankDeviceExpire);
  const [pixels, setPixels] = useState<
    Array<{
      key: string;
      provider: PixelProvider;
      pixelId: string;
      label: string;
    }>
  >([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [devices, setDevices] = useState<Record<DeviceName, DeviceDraft>>(blankDevices);
  const [hostName, setHostName] = useState("");
  const [dns, setDns] = useState<Array<{ type: string; name: string; value: string }>>([]);
  const [stats, setStats] = useState<
    Record<
      string,
      {
        clicks: number;
        uniques: number;
        conversions: number;
        subscribers: number;
        beehiivSubscribers: number | null;
        beehiivSubscribersPartial: boolean;
        amount: number;
        byDay: Array<{
          date: string;
          clicks: number;
          conversions: number;
          subscribers: number;
        }>;
        byHour: Array<{ hour: string; clicks: number; conversions: number }>;
        byDevice: Array<{
          device: string;
          clicks: number;
          conversions: number;
        }>;
        byCountry: Array<{ country: string; clicks: number }>;
      }
    >
  >({});
  const [webhooks, setWebhooks] = useState({
    all: "",
    mobile: "",
    tablet: "",
    desktop: "",
    agent: "",
    conversion: "",
    subscription: "",
  });
  const [cloudflare, setCloudflare] = useState<{
    configured: boolean;
    connected: boolean;
    accountName: string | null;
  } | null>(null);
  const [dnsNote, setDnsNote] = useState("");
  const [dnsHostId, setDnsHostId] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<AccessAccount[]>([]);
  const [sharedZones, setSharedZones] = useState<SharedZone[]>([]);
  const [domainShares, setDomainShares] = useState<DomainShareList[]>([]);
  const [linkShares, setLinkShares] = useState<LinkShareList[]>([]);
  const [pendingLinkInvites, setPendingLinkInvites] = useState<PendingLinkInvites[]>([]);
  const [subdomainDraft, setSubdomainDraft] = useState<Record<string, string>>({});
  const [connectHref, setConnectHref] = useState("/api/auth/cloudflare?next=/app");
  const [connectUrl, setConnectUrl] = useState(
    `${FREDIRECT_POSTBACK_ORIGIN}/api/auth/cloudflare?next=%2Fapp`,
  );

  const load = useCallback(async () => {
    if (!ready) {
      setBooting(false);
      return;
    }
    setError(null);
    try {
      const [linkRes, domainRes, programRes, affiliateRes, cloudflareRes, accessRes] =
        await Promise.all([
          fetch("/api/v1/links", { credentials: "include" }),
          fetch("/api/v1/domains", { credentials: "include" }),
          fetch("/api/v1/programs", { credentials: "include" }),
          fetch("/api/affiliate-links", { credentials: "include" }),
          fetch("/api/v1/cloudflare", { credentials: "include" }),
          fetch("/api/v1/access", { credentials: "include" }),
        ]);
      const linkJson = (await linkRes.json()) as {
        links?: LinkView[];
        error?: string;
      };
      const domainJson = (await domainRes.json()) as {
        domains?: DomainRow[];
        error?: string;
      };
      const programJson = (await programRes.json()) as { programs?: Program[] };
      const affiliateJson = (await affiliateRes.json()) as {
        links?: Array<{
          id: string;
          name: string;
          url: string;
          signup_url?: string | null;
          pages?: Array<{ id: string; label: string; url: string }>;
        }>;
      };
      if (!linkRes.ok) throw new Error(linkJson.error || t("errors.loadLinks"));
      const nextLinks = linkJson.links ?? [];
      setLinks(nextLinks);
      if (!seededEmpty.current) {
        seededEmpty.current = true;
        if (nextLinks.length === 0) setComposer(true);
      }
      setDomains(domainJson.domains ?? []);
      setPrograms(programJson.programs ?? []);
      setAffiliates(
        (affiliateJson.links ?? []).map((row) => ({
          id: row.id,
          name: row.name,
          url: row.url,
          signupUrl: row.signup_url ?? null,
          pages: row.pages ?? [],
        })),
      );
      setDomainId(
        (current) =>
          current || domainJson.domains?.find((domain) => domain.canEdit !== false)?.id || "",
      );
      if (accessRes.ok) {
        const accessJson = (await accessRes.json()) as {
          accounts?: AccessAccount[];
          domainShares?: DomainShareList[];
          linkShares?: LinkShareList[];
          pendingLinkInvites?: PendingLinkInvites[];
          sharedZones?: SharedZone[];
        };
        setAccounts(accessJson.accounts ?? []);
        setDomainShares(accessJson.domainShares ?? []);
        setLinkShares(accessJson.linkShares ?? []);
        setPendingLinkInvites(accessJson.pendingLinkInvites ?? []);
        setSharedZones(accessJson.sharedZones ?? []);
      }
      if (cloudflareRes.ok) {
        const cloudflareJson = (await cloudflareRes.json()) as {
          configured?: boolean;
          connected?: boolean;
          accountName?: string | null;
        };
        setCloudflare({
          configured: Boolean(cloudflareJson.configured),
          connected: Boolean(cloudflareJson.connected),
          accountName: cloudflareJson.accountName ?? null,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errors.loadLinks"));
    } finally {
      setBooting(false);
    }
  }, [ready, t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!ready) return;
    void fetch("/api/v1/brand-guides", { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) return;
        const json = (await res.json()) as {
          guides?: Array<{ id: string; name: string; theme: PageTheme }>;
        };
        if (Array.isArray(json.guides)) setBrandGuides(json.guides);
      })
      .catch(() => undefined);
  }, [ready]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const flag = params.get("cloudflare");
    if (flag === "connected") setDnsNote(t("notes.cloudflareConnected"));
    else if (flag === "denied") setDnsNote(t("notes.cloudflareDenied"));
    else if (flag === "unconfigured") setDnsNote(t("notes.cloudflareUnconfigured"));
    else if (flag === "forbidden") setDnsNote(t("notes.cloudflareForbidden"));
    else if (flag === "failed") setDnsNote(t("notes.cloudflareFailed"));
    if (flag) {
      params.delete("cloudflare");
      const query = params.toString();
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${query ? `?${query}` : ""}`,
      );
    }
    const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`;
    const href = `/api/auth/cloudflare?next=${encodeURIComponent(next)}`;
    setConnectHref(href);
    setConnectUrl(`${window.location.origin}${href}`);
  }, [t]);

  useEffect(() => {
    if (!optInOn || !ready) return;
    void fetch("/api/v1/audience", { credentials: "include" })
      .then((res) => res.json())
      .then((json) => setAudience(json))
      .catch(() => setAudience(null));
  }, [optInOn, ready]);

  useEffect(() => {
    if (!optInOn || optInKind !== "form" || !optInTarget) {
      setOptInCustom([]);
      return;
    }
    const params = new URLSearchParams({
      provider: optInProvider,
      targetId: optInTarget,
    });
    void fetch(`/api/v1/audience?${params}`, { credentials: "include" })
      .then((res) => res.json())
      .then((json) => setOptInCustom(Array.isArray(json.fields) ? json.fields : []))
      .catch(() => setOptInCustom([]));
  }, [optInOn, optInKind, optInProvider, optInTarget]);

  useEffect(() => {
    if (!affiliateId || affiliatePageId) return;
    const found = affiliates.find((row) => row.id === affiliateId);
    if (!found) return;
    const pages = [
      ...(found.pages.length > 0
        ? found.pages
        : [{ id: "primary", label: "Affiliate link", url: found.url }]),
      ...(found.signupUrl
        ? [
            {
              id: "signup",
              label: "Affiliate sign-up link",
              url: found.signupUrl,
            },
          ]
        : []),
    ];
    const match = pages.find((page) => page.url === destinationUrl);
    if (match) setAffiliatePageId(match.id);
  }, [affiliateId, affiliatePageId, affiliates, destinationUrl]);

  const selectedHost =
    domains.find((row) => row.id === domainId)?.hostname ?? t("composer.yourDomain");
  const chosenAffiliate = affiliates.find((row) => row.id === affiliateId);
  const affiliatePages = chosenAffiliate
    ? [
        ...(chosenAffiliate.pages.length > 0
          ? chosenAffiliate.pages
          : [
              {
                id: "primary",
                label: t("composer.affiliateLink"),
                url: chosenAffiliate.url,
              },
            ]),
        ...(chosenAffiliate.signupUrl
          ? [
              {
                id: "signup",
                label: t("composer.affiliateSignupLink"),
                url: chosenAffiliate.signupUrl,
              },
            ]
          : []),
      ]
    : [];

  const checkFrame = async (url: string, setNote: (note: string) => void) => {
    if (!url.trim() || !ready) return;
    const res = await fetch("/api/v1/links/frame-check", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    const json = (await res.json()) as { status?: string };
    if (json.status === "allowed") setNote(t("frame.allowed"));
    else if (json.status === "blocked") setNote(t("frame.blocked"));
    else if (json.status === "refused") setNote(t("frame.refused"));
    else setNote(t("frame.unknown"));
  };

  const reset = () => {
    setEditingId(null);
    setSlug("");
    setDestinationUrl("");
    setAffiliateId("");
    setAffiliatePageId("");
    setFrameNote("");
    setMode("redirect");
    setEnabled(true);
    setTitle("");
    setIntro("");
    setDisclosure("");
    setShareImageUrl("");
    setPassword("");
    setOptInOn(false);
    setOptInKind("form");
    setOptInProvider("highlevel");
    setOptInTarget("");
    setOptInFields(["email"]);
    setStyleOn(false);
    setStyleSource("");
    setPageTheme(DEFAULT_PAGE_THEME);
    setOptInEmbed("");
    setSparkloopScript("");
    setSparkloopUrl("");
    setExpires(false);
    setExpireScope("all");
    setExpireMode("after");
    setExpireAmount("7");
    setExpireUnit("days");
    setExpiresAt("");
    setExpiredUrl("");
    setWebhooks({
      all: "",
      mobile: "",
      tablet: "",
      desktop: "",
      agent: "",
      conversion: "",
      subscription: "",
    });
    setPerDevice(false);
    setDeviceLimit({
      mobile: false,
      tablet: false,
      desktop: false,
      agent: false,
    });
    setDeviceExpire(blankDeviceExpire());
    setPixels([]);
    setCards([]);
    setSocialStyle("logos");
    setSocials([]);
    setDevices(blankDevices());
  };

  const startNew = () => {
    reset();
    setNotice(null);
    setComposer(true);
  };

  const cancelComposer = () => {
    reset();
    setComposer(false);
  };

  const edit = (link: LinkView) => {
    setNotice(null);
    setComposer(true);
    setEditingId(link.id);
    setDomainId(link.domainId);
    setSlug(link.slug);
    setDestinationUrl(link.destinationUrl);
    setAffiliateId(link.affiliateLinkId ?? "");
    setAffiliatePageId("");
    setMode(link.mode);
    setEnabled(link.enabled);
    setTitle(link.title ?? "");
    setIntro(link.intro ?? "");
    setDisclosure(link.disclosure ?? "");
    setShareImageUrl(link.shareImageUrl ?? "");
    setPassword("");
    const savedOptIn = link.optIn;
    setOptInOn(Boolean(savedOptIn && savedOptIn.mode !== "off"));
    setOptInKind(savedOptIn?.mode === "embed" ? "embed" : "form");
    setOptInProvider(savedOptIn?.provider === "beehiiv" ? "beehiiv" : "highlevel");
    setOptInTarget(savedOptIn?.targetId ?? "");
    setOptInFields(savedOptIn?.fields?.length ? savedOptIn.fields : ["email"]);
    setStyleOn(Boolean(link.pageTheme));
    setStyleSource("");
    setPageTheme(link.pageTheme ?? DEFAULT_PAGE_THEME);
    setOptInEmbed(savedOptIn?.embedUrl ?? "");
    setSparkloopScript(savedOptIn?.sparkloopId ?? "");
    setSparkloopUrl(savedOptIn?.sparkloopUrl ?? "");
    const nextExpire = blankDeviceExpire();
    for (const device of link.devices) {
      if (!device.visitExpiresAt) continue;
      nextExpire[device.device] = {
        on: true,
        mode: "on",
        amount: "7",
        unit: "days",
        at: localStamp(device.visitExpiresAt),
      };
    }
    const perVisit = DEVICE_NAMES.some((device) => nextExpire[device].on);
    if (link.visitTtl) {
      setExpires(true);
      setExpireScope("all");
      setExpireMode("after");
      setExpireAmount(String(link.visitTtl.amount));
      setExpireUnit(link.visitTtl.unit);
    } else {
      setExpires(Boolean(link.expiresAt) || perVisit);
      setExpireScope(link.expiresAt || !perVisit ? "all" : "device");
      setExpireMode("on");
    }
    setWebhooks({
      all: link.webhooks?.all ?? "",
      mobile: link.webhooks?.mobile ?? "",
      tablet: link.webhooks?.tablet ?? "",
      desktop: link.webhooks?.desktop ?? "",
      agent: link.webhooks?.agent ?? "",
      conversion: link.webhooks?.conversion ?? "",
      subscription: link.webhooks?.subscription ?? "",
    });
    setDeviceExpire(nextExpire);
    setExpiresAt(localStamp(link.expiresAt));
    setExpiredUrl(link.expiredDestinationUrl ?? "");
    setPerDevice(link.devices.length > 0);
    setPixels(
      link.pixels.map((pixel) => ({
        key: `${pixel.provider}-${pixel.pixelId}`,
        provider: pixel.provider,
        pixelId: pixel.pixelId,
        label: pixel.label ?? "",
      })),
    );
    setSocialStyle(link.socialStyle ?? "logos");
    setSocials(
      (link.socials ?? []).map((row, index) => ({
        key: `${row.platform}-${index}`,
        platform: row.platform,
        url: row.url,
        name: row.name ?? "",
        imageUrl: row.imageUrl ?? "",
      })),
    );
    setCards(
      link.items.map((item) => ({
        key: item.id,
        id: item.id,
        kind: item.kind,
        title: item.title,
        body: item.body ?? "",
        url: item.url ?? "",
        imageUrl: item.imageUrl ?? "",
        videoUrl: item.videoUrl ?? "",
        openIn: item.openIn ?? "iframe",
        frameNote: "",
      })),
    );
    const next = blankDevices();
    const limits = {
      mobile: false,
      tablet: false,
      desktop: false,
      agent: false,
    };
    for (const device of link.devices) {
      next[device.device] = {
        url: device.destinationUrl,
        expiresAt: localStamp(device.expiresAt),
        limitMode: device.visitTtl ? "span" : "date",
        amount: String(device.visitTtl?.amount ?? 7),
        unit: device.visitTtl?.unit ?? "days",
      };
      limits[device.device] = Boolean(device.expiresAt || device.visitTtl);
    }
    setDeviceLimit(limits);
    setDevices(next);
  };

  const connectAudience = async (provider: "beehiiv" | "highlevel") => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/audience", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          apiKey: provider === "beehiiv" ? beehiivKey : hlToken,
          locationId: provider === "highlevel" ? hlLocation : undefined,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || t("errors.saveKey"));
      if (provider === "beehiiv") setBeehiivKey("");
      else {
        setHlToken("");
        setHlLocation("");
      }
      const listed = await fetch("/api/v1/audience", {
        credentials: "include",
      });
      setAudience(await listed.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errors.saveKey"));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (accountSession) return;
    try {
      if (localStorage.getItem("ec_link_terms_accepted") === "1") setTermsAccepted(true);
    } catch {
      /* storage unavailable */
    }
  }, [accountSession]);

  const save = async () => {
    if (!ready) return;
    if (!accountSession && !termsAccepted && !termsChecked) {
      setError(t("errors.acceptTerms"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let resolvedExpires: string | null = null;
      let visitTtl: { amount: number; unit: ExpireUnit } | null = null;
      const visitAt: Partial<Record<DeviceName, string>> = {};
      if (expires && expireMode === "after" && expireScope === "all") {
        const amount = Number(expireAmount);
        if (!Number.isInteger(amount) || amount < 1 || amount > 999) {
          setError(t("errors.linkSpan"));
          setBusy(false);
          return;
        }
        visitTtl = { amount, unit: expireUnit };
      } else if (expires && expireScope === "all") {
        resolvedExpires = resolveExpireChoice({
          mode: expireMode,
          amount: expireAmount,
          unit: expireUnit,
          at: expiresAt,
        });
        if (!resolvedExpires) {
          setError(t("errors.linkDate"));
          setBusy(false);
          return;
        }
      }
      if (expires && expireScope === "device") {
        const names = DEVICE_NAMES;
        if (!names.some((device) => deviceExpire[device].on)) {
          setError(t("errors.deviceExpiryNone"));
          setBusy(false);
          return;
        }
        for (const device of names) {
          if (!deviceExpire[device].on) continue;
          const at = resolveExpireChoice(deviceExpire[device]);
          if (!at) {
            setError(t("errors.deviceExpiry", { device: t(`devices.${device}`) }));
            setBusy(false);
            return;
          }
          visitAt[device] = at;
        }
      }
      if (perDevice) {
        for (const device of DEVICE_NAMES) {
          if (!devices[device].url.trim() || !deviceLimit[device]) continue;
          if (devices[device].limitMode === "span") {
            const amount = Number(devices[device].amount);
            if (!Number.isInteger(amount) || amount < 1 || amount > 999) {
              setError(t("errors.deviceSpan", { device: t(`devices.${device}`) }));
              setBusy(false);
              return;
            }
          } else if (!devices[device].expiresAt) {
            setError(t("errors.deviceDate", { device: t(`devices.${device}`) }));
            setBusy(false);
            return;
          }
        }
      }
      const deviceNames = DEVICE_NAMES;
      const deviceRows = deviceNames
        .filter((device) => (perDevice && devices[device].url.trim()) || visitAt[device])
        .map((device) => ({
          device,
          destinationUrl: devices[device].url.trim() || destinationUrl,
          expiresAt:
            perDevice &&
            deviceLimit[device] &&
            devices[device].limitMode === "date" &&
            devices[device].expiresAt
              ? new Date(devices[device].expiresAt).toISOString()
              : null,
          visitTtl:
            perDevice && deviceLimit[device] && devices[device].limitMode === "span"
              ? {
                  amount: Number(devices[device].amount),
                  unit: devices[device].unit,
                }
              : null,
          visitExpiresAt: visitAt[device] ?? null,
        }));
      const res = await fetch(editingId ? `/api/v1/links/${editingId}` : "/api/v1/links", {
        method: editingId ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          domainId,
          slug,
          destinationUrl,
          affiliateLinkId: affiliateId || null,
          mode,
          enabled,
          title,
          intro,
          disclosure,
          shareImageUrl,
          password: password ? password : editingId ? undefined : null,
          optIn: optInOn
            ? {
                mode: optInKind,
                provider: optInProvider,
                targetId: optInTarget || null,
                fields: optInFields,
                embedUrl: optInKind === "embed" ? optInEmbed : null,
                sparkloopScript: sparkloopScript.trim() || null,
                sparkloopUrl: sparkloopUrl.trim() || null,
              }
            : { mode: "off" },
          expiresAt: resolvedExpires,
          visitTtl,
          expiredDestinationUrl: expires ? expiredUrl : null,
          webhooks,
          devices: deviceRows,
          pixels,
          items: cards.map((card) => ({
            id: card.id,
            kind: card.kind,
            title: card.title,
            body: card.body,
            url: card.url,
            imageUrl: card.imageUrl,
            videoUrl: card.videoUrl,
            openIn: card.openIn,
          })),
          socialStyle: mode === "bonus" ? socialStyle : "logos",
          socials:
            mode === "bonus"
              ? socials
                  .filter((row) => row.url.trim())
                  .map((row) => ({
                    platform: row.platform,
                    url: row.url.trim(),
                    name: row.name.trim() || null,
                    imageUrl: row.imageUrl.trim() || null,
                  }))
              : [],
          pageTheme:
            styleOn && (mode === "bonus" || (optInOn && optInKind === "form")) ? pageTheme : null,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || t("errors.saveLink"));
      if (!accountSession) {
        try {
          localStorage.setItem("ec_link_terms_accepted", "1");
        } catch {
          /* storage unavailable */
        }
        setTermsAccepted(true);
      }
      const pending = domains.find((row) => row.id === domainId)?.status !== "active";
      reset();
      setComposer(false);
      setNotice(pending ? t("notes.savedPendingDns") : t("notes.saved"));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errors.saveLink"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (!ready) return;
    await fetch(`/api/v1/links/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    await load();
  };

  const downloadQr = async (id: string, code: string) => {
    const res = await fetch(qrImageUrl(id));
    if (!res.ok) return;
    const blob = await res.blob();
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = `${code}-qr.png`;
    anchor.click();
    URL.revokeObjectURL(href);
  };

  const loadStats = async (id: string) => {
    const res = await fetch(`/api/v1/links/${id}/stats`, {
      credentials: "include",
    });
    const json = (await res.json()) as {
      clicks?: number;
      uniques?: number;
      conversions?: number;
      subscribers?: number;
      beehiivSubscribers?: number | null;
      beehiivSubscribersPartial?: boolean;
      amount?: number;
      byDay?: Array<{
        date: string;
        clicks: number;
        conversions: number;
        subscribers?: number;
      }>;
      byHour?: Array<{ hour: string; clicks: number; conversions: number }>;
      byDevice?: Array<{
        device: string;
        clicks: number;
        conversions: number;
      }>;
      byCountry?: Array<{ country: string; clicks: number }>;
    };
    setStats((prev) => ({
      ...prev,
      [id]: {
        clicks: json.clicks ?? 0,
        uniques: json.uniques ?? 0,
        conversions: json.conversions ?? 0,
        subscribers: json.subscribers ?? 0,
        beehiivSubscribers: json.beehiivSubscribers ?? null,
        beehiivSubscribersPartial: json.beehiivSubscribersPartial ?? false,
        amount: json.amount ?? 0,
        byDay: (json.byDay ?? []).map((row) => ({
          ...row,
          subscribers: row.subscribers ?? 0,
        })),
        byHour: json.byHour ?? [],
        byDevice: json.byDevice ?? [],
        byCountry: json.byCountry ?? [],
      },
    }));
  };

  const addHostname = async (hostname: string) => {
    const name = hostname.trim();
    if (!ready || !name) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/domains", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hostname: name }),
      });
      const json = (await res.json()) as {
        error?: string;
        domain?: { id?: string };
        records?: Array<{ type: string; name: string; value: string }>;
        dns?: { published?: boolean; error?: string; written?: number } | null;
      };
      if (!res.ok) throw new Error(json.error || t("errors.addDomain"));
      setDns(json.records ?? []);
      if (json.domain?.id) setDnsHostId(json.domain.id);
      if (json.dns?.published) {
        setDnsNote(
          json.dns.written ? t("notes.cloudflarePublished") : t("notes.cloudflareAlreadyHad"),
        );
      } else if (json.dns?.error) setDnsNote(json.dns.error);
      if (name === hostName.trim()) setHostName("");
      await load();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errors.addDomain"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const verifyDomain = async (id: string) => {
    const res = await fetch(`/api/v1/domains/${id}/verify`, {
      method: "POST",
      credentials: "include",
    });
    const json = (await res.json()) as {
      records?: Array<{ type: string; name: string; value: string }>;
      error?: string;
    };
    if (!res.ok) {
      setError(json.error || t("errors.checkDns"));
      return;
    }
    setDnsHostId(id);
    setDns(json.records ?? []);
    await load();
  };

  const publishDns = async (id: string) => {
    setError(null);
    setDnsHostId(id);
    const checked = await fetch(`/api/v1/domains/${id}/verify`, {
      method: "POST",
      credentials: "include",
    });
    const listed = (await checked.json()) as {
      records?: Array<{ type: string; name: string; value: string }>;
      error?: string;
    };
    if (!checked.ok) {
      setError(listed.error || t("errors.loadDns"));
      return;
    }
    setDns(listed.records ?? []);
    const res = await fetch(`/api/v1/domains/${id}/dns`, {
      method: "POST",
      credentials: "include",
    });
    const json = (await res.json()) as { error?: string; written?: number };
    if (res.ok) {
      setDnsNote(json.written ? t("notes.recordsSent") : t("notes.cloudflareAlreadyHad"));
    } else if (res.status === 409) {
      setDnsNote(t("notes.createRecordsElsewhere"));
    } else {
      setDnsNote(json.error || t("errors.sendRecords"));
    }
    await load();
  };

  const mintInvite = async (
    path: string,
    body?: Record<string, unknown>,
  ): Promise<string | null> => {
    setError(null);
    const res = await fetch(path, {
      method: "POST",
      credentials: "include",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !json.url) {
      setError(json.error || t("errors.createInvite"));
      return null;
    }
    await load();
    return json.url;
  };

  const changeShare = async (path: string, body: Record<string, unknown>) => {
    setError(null);
    const res = await fetch(path, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(json.error || t("errors.updateAccess"));
      return;
    }
    await load();
  };

  const revokeInvite = async (path: string, inviteId: string) => {
    setError(null);
    const res = await fetch(path, {
      method: "DELETE",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteId }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(json.error || t("errors.revokeInvite"));
      return;
    }
    await load();
  };

  const removeDomain = async (domain: DomainRow) => {
    if (!window.confirm(t("domain.confirmRemove", { hostname: domain.hostname }))) return;
    setError(null);
    const res = await fetch(`/api/v1/domains/${domain.id}`, {
      method: "DELETE",
      credentials: "include",
    });
    const json = (await res.json().catch(() => null)) as {
      error?: string;
    } | null;
    if (!res.ok) {
      setError(json?.error || t("errors.removeDomain"));
      return;
    }
    if (domainId === domain.id) setDomainId("");
    setDnsNote(t("notes.domainRemoved", { hostname: domain.hostname }));
    await load();
  };

  const disconnectCloudflare = async (connectionId: string) => {
    await fetch(`/api/v1/cloudflare?connectionId=${encodeURIComponent(connectionId)}`, {
      method: "DELETE",
      credentials: "include",
    });
    setDnsNote(t("notes.cloudflareDisconnected"));
    await load();
  };

  const selectedDomain = domains.find((row) => row.id === domainId);
  const richBeehiiv = (chunks: ReactNode) => <ProductLink href={BEEHIIV_URL}>{chunks}</ProductLink>;
  const richSparkloop = (chunks: ReactNode) => (
    <ProductLink href={SPARKLOOP_URL}>{chunks}</ProductLink>
  );
  const richHighLevel = (chunks: ReactNode) => (
    <ProductLink href={HIGHLEVEL_URL}>{chunks}</ProductLink>
  );
  const richTerms = (chunks: ReactNode) => (
    <a className="text-primary" href="/terms">
      {chunks}
    </a>
  );
  const statusLabel = (status: string) =>
    t.has(`domain.status.${status}` as never) ? t(`domain.status.${status}` as never) : status;
  const sharesFor = (domainId: string) =>
    domainShares.find((row) => row.domainId === domainId)?.shares ?? [];
  const pendingFor = (domainId: string) =>
    domainShares.find((row) => row.domainId === domainId)?.pendingInvites ?? [];
  const coveredByAccount = (hostname: string) =>
    accounts.some((account) => account.zones.some((zone) => hostUnderApex(hostname, zone.apex))) ||
    sharedZones.some((zone) => hostUnderApex(hostname, zone.apex));
  const looseDomains = domains.filter(
    (domain) => domain.kind === "custom" && !coveredByAccount(domain.hostname),
  );

  const addedHost = (domain: DomainRow) => (
    <div
      key={domain.id}
      className="space-y-2 rounded-md border border-border bg-background px-3 py-2"
    >
      <div className="flex flex-wrap items-center gap-3 text-2 text-text-primary">
        <span>
          {domain.hostname} · {statusLabel(domain.status)}
        </span>
        {domain.owned !== false ? (
          <button
            type="button"
            className="text-text-secondary"
            aria-label={t("members.removeNamed", { name: domain.hostname })}
            onClick={() => void removeDomain(domain)}
          >
            ×
          </button>
        ) : null}
        {domain.owned !== false ? (
          <>
            <button
              type="button"
              className="text-primary"
              onClick={() => void verifyDomain(domain.id)}
            >
              {t("domain.checkDns")}
            </button>
            <button
              type="button"
              className="text-primary"
              onClick={() => void publishDns(domain.id)}
            >
              {t("domain.dnsSettings")}
            </button>
          </>
        ) : null}
      </div>
      {domain.owned !== false ? (
        <InviteLinks
          title={t("domain.shareOnly", { hostname: domain.hostname })}
          managerDetail={t("domain.shareOnlyManager", { hostname: domain.hostname })}
          editorDetail={t("domain.shareOnlyEditor", { hostname: domain.hostname })}
          mint={(role) => mintInvite(`/api/v1/domains/${domain.id}/invites`, { role })}
        />
      ) : (
        <p className="text-2 text-text-muted">
          {domain.canEdit !== false
            ? t("domain.sharedEditor", { hostname: domain.hostname })
            : t("domain.sharedManager", { hostname: domain.hostname })}
        </p>
      )}
      {dnsHostId === domain.id && dns.length > 0 ? (
        <div className="space-y-1">
          {dns.map((row) => (
            <p key={`${row.type}-${row.name}`} className="text-2 text-text-secondary">
              {t("domain.dnsRecord", { type: row.type, name: row.name, value: row.value })}
            </p>
          ))}
        </div>
      ) : null}
      {domain.owned !== false ? (
        <MemberList
          title={t("domain.people", { name: domain.hostname })}
          empty={t("domain.peopleEmpty", { name: domain.hostname })}
          members={sharesFor(domain.id)}
          onRole={(userId, role) =>
            void changeShare(`/api/v1/domains/${domain.id}/shares`, {
              userId,
              role,
            })
          }
          onRemove={(userId) =>
            void changeShare(`/api/v1/domains/${domain.id}/shares`, {
              userId,
              role: null,
            })
          }
        />
      ) : null}
      {domain.owned !== false ? (
        <PendingInvites
          invites={pendingFor(domain.id)}
          onRevoke={(inviteId) =>
            void revokeInvite(`/api/v1/domains/${domain.id}/invites`, inviteId)
          }
        />
      ) : null}
    </div>
  );

  const setupSteps = [t("setup.domain"), t("setup.connect"), t("setup.create")];

  return (
    <div className="px-5 py-6 space-y-8">
      {error ? (
        <p className="text-2 text-red-11">{translateDomainError(error, tDomainError)}</p>
      ) : null}
      {!booting && domains.length === 0 ? (
        <ol className="space-y-3 rounded-xl border border-border bg-background-secondary/40 p-5">
          {setupSteps.map((step, index) => (
            <li key={step} className="flex gap-3 text-2 text-text-primary">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-1 font-semibold text-primary-foreground">
                {index + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
      ) : null}
      <PanelSection title={t("domain.title")} hint={t("domain.hint")}>
        {cloudflare?.configured === false ? (
          <p className="text-2 text-text-muted">{t("domain.noCloudflare")}</p>
        ) : (
          <div className="space-y-2">
            <a
              href={connectHref}
              target="_top"
              className="inline-flex rounded-md bg-primary px-4 py-2 text-2 text-primary-foreground"
            >
              {accounts.length > 0 ? t("domain.connectAnother") : t("domain.connect")}
            </a>
            <label className="text-2 text-text-muted block">
              {t("domain.connectLink")}
              <input
                className={inputClass}
                readOnly
                value={connectUrl}
                aria-label={t("domain.connectLinkAria")}
                onFocus={(e) => e.currentTarget.select()}
              />
            </label>
            <p className="text-2 text-text-muted">{t("domain.connectLinkHelp")}</p>
            <button
              type="button"
              className="text-2 text-primary"
              onClick={() => void navigator.clipboard.writeText(connectUrl)}
            >
              {t("domain.copyConnectLink")}
            </button>
          </div>
        )}
        {accounts.map((account) => (
          <div key={account.id} className="space-y-4 rounded-lg border border-border p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-3 font-semibold text-text-primary">
                {account.accountName || t("domain.cloudflareAccount")}
              </p>
              <button
                type="button"
                className="text-2 text-text-secondary"
                onClick={() => void disconnectCloudflare(account.id)}
              >
                {t("domain.disconnect")}
              </button>
            </div>
            <div className="space-y-2">
              <InviteLinks
                title={t("domain.shareAccount")}
                managerDetail={t("domain.shareAccountManager")}
                editorDetail={t("domain.shareAccountEditor")}
                mint={(role) =>
                  mintInvite("/api/v1/cloudflare/invites", {
                    connectionId: account.id,
                    role,
                  })
                }
              />
              <MemberList
                title={t("domain.accountPeople")}
                empty={t("domain.accountPeopleEmpty")}
                members={account.shares}
                onRole={(userId, role) =>
                  void changeShare("/api/v1/cloudflare/shares", {
                    connectionId: account.id,
                    userId,
                    role,
                  })
                }
                onRemove={(userId) =>
                  void changeShare("/api/v1/cloudflare/shares", {
                    connectionId: account.id,
                    userId,
                    role: null,
                  })
                }
              />
              <PendingInvites
                invites={account.pendingInvites ?? []}
                onRevoke={(inviteId) => void revokeInvite("/api/v1/cloudflare/invites", inviteId)}
              />
            </div>
            {account.zones.length === 0 ? (
              <p className="text-2 text-text-muted">{t("domain.accountNoDomains")}</p>
            ) : (
              <div className="space-y-4">
                {account.zones.map((zone) => {
                  const added = domains.filter(
                    (domain) =>
                      domain.kind === "custom" && hostUnderApex(domain.hostname, zone.apex),
                  );
                  const apexAdded = added.some(
                    (domain) => domain.hostname.toLowerCase() === zone.apex.toLowerCase(),
                  );
                  return (
                    <div key={zone.zoneId} className="space-y-3">
                      <p className="text-2 font-medium text-text-primary">{zone.apex}</p>
                      <InviteLinks
                        title={t("domain.shareZone", { domain: zone.apex })}
                        managerLabel={t("domain.zoneManagerLabel")}
                        editorLabel={t("domain.zoneEditorLabel")}
                        managerDetail={t("domain.zoneManagerDetail", { domain: zone.apex })}
                        editorDetail={t("domain.zoneEditorDetail", { domain: zone.apex })}
                        mint={(role) =>
                          mintInvite("/api/v1/zones/invites", {
                            zoneId: zone.zoneId,
                            role,
                          })
                        }
                      />
                      <MemberList
                        title={t("domain.people", { name: zone.apex })}
                        empty={t("domain.peopleEmpty", { name: zone.apex })}
                        members={zone.shares}
                        onRole={(userId, role) =>
                          void changeShare("/api/v1/zones/shares", {
                            zoneId: zone.zoneId,
                            userId,
                            role,
                          })
                        }
                        onRemove={(userId) =>
                          void changeShare("/api/v1/zones/shares", {
                            zoneId: zone.zoneId,
                            userId,
                            role: null,
                          })
                        }
                      />
                      <PendingInvites
                        invites={zone.pendingInvites ?? []}
                        onRevoke={(inviteId) =>
                          void revokeInvite("/api/v1/zones/invites", inviteId)
                        }
                      />
                      <div className="flex flex-wrap items-end gap-2">
                        {apexAdded ? null : (
                          <button
                            type="button"
                            className="rounded-md bg-primary px-3 py-1.5 text-2 text-primary-foreground"
                            onClick={() => void addHostname(zone.apex)}
                          >
                            {t("domain.addApex", { domain: zone.apex })}
                          </button>
                        )}
                        <label className="text-2 text-text-muted">
                          {t("domain.subdomain")}
                          <input
                            className={`${inputClass} mt-1 max-w-[12rem]`}
                            value={subdomainDraft[zone.zoneId] ?? ""}
                            onChange={(e) =>
                              setSubdomainDraft((rows) => ({
                                ...rows,
                                [zone.zoneId]: e.target.value,
                              }))
                            }
                            placeholder="go"
                            aria-describedby={`subdomain-hint-${zone.zoneId}`}
                          />
                        </label>
                        <button
                          type="button"
                          className="shrink-0 rounded-md border border-border px-3 py-1.5 text-2 text-text-primary"
                          onClick={() => {
                            const hostname = hostnameFromLabel(
                              subdomainDraft[zone.zoneId] ?? "",
                              zone.apex,
                            );
                            if (!hostname || hostname === zone.apex.toLowerCase()) {
                              setError(t("errors.subdomainOf", { domain: zone.apex }));
                              return;
                            }
                            void addHostname(hostname).then((added) => {
                              if (!added) return;
                              setSubdomainDraft((rows) => ({
                                ...rows,
                                [zone.zoneId]: "",
                              }));
                            });
                          }}
                        >
                          {t("domain.addSubdomain")}
                        </button>
                      </div>
                      <p id={`subdomain-hint-${zone.zoneId}`} className="text-2 text-text-muted">
                        {t("domain.subdomainHint", { domain: zone.apex })}
                      </p>
                      {added.length > 0 ? (
                        <div className="space-y-2">{added.map(addedHost)}</div>
                      ) : (
                        <p className="text-2 text-text-muted">{t("domain.notAdded")}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
        {dnsNote ? (
          <p className="text-2 text-text-secondary">
            {translateDomainError(dnsNote, tDomainError)}
          </p>
        ) : null}
        {sharedZones.length > 0 ? (
          <div className="space-y-3">
            <p className="text-2 font-medium text-text-primary">{t("domain.sharedWithYou")}</p>
            {sharedZones.map((zone) => {
              const added = domains.filter(
                (domain) => domain.kind === "custom" && hostUnderApex(domain.hostname, zone.apex),
              );
              return (
                <div key={zone.zoneId} className="space-y-2 rounded-md border border-border p-3">
                  <p className="text-2 font-medium text-text-primary">{zone.apex}</p>
                  <p className="text-2 text-text-muted">
                    {zone.role === "editor"
                      ? t("domain.sharedZoneEditor")
                      : t("domain.sharedZoneManager")}
                  </p>
                  {zone.role === "editor" ? (
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="text-2 text-text-muted">
                        {t("domain.subdomain")}
                        <input
                          className={`${inputClass} mt-1 max-w-[12rem]`}
                          value={subdomainDraft[zone.zoneId] ?? ""}
                          onChange={(e) =>
                            setSubdomainDraft((rows) => ({
                              ...rows,
                              [zone.zoneId]: e.target.value,
                            }))
                          }
                          placeholder="go"
                        />
                      </label>
                      <button
                        type="button"
                        className="shrink-0 rounded-md border border-border px-3 py-1.5 text-2 text-text-primary"
                        onClick={() => {
                          const hostname = hostnameFromLabel(
                            subdomainDraft[zone.zoneId] ?? "",
                            zone.apex,
                          );
                          if (!hostname) return;
                          void addHostname(hostname).then((ok) => {
                            if (!ok) return;
                            setSubdomainDraft((rows) => ({
                              ...rows,
                              [zone.zoneId]: "",
                            }));
                          });
                        }}
                      >
                        {t("domain.addSubdomain")}
                      </button>
                    </div>
                  ) : null}
                  {added.length > 0 ? (
                    <div className="space-y-2">{added.map(addedHost)}</div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
        <div className="space-y-2">
          <p className="text-2 text-text-secondary">
            {accounts.length > 0 ? t("domain.addHostnameOther") : t("domain.addHostname")}
          </p>
          <p className="text-2 text-text-muted">{t("domain.fullNameHint", { zone: LINK_ZONE })}</p>
          <div className="flex gap-2">
            <input
              className={inputClass}
              value={hostName}
              onChange={(e) => setHostName(e.target.value)}
              placeholder="go.example.com"
              aria-label={t("domain.fullHostname")}
            />
            <button
              type="button"
              className="shrink-0 rounded-md bg-primary px-4 py-2 text-2 text-primary-foreground"
              onClick={() => void addHostname(hostName)}
            >
              {t("domain.addDomain")}
            </button>
          </div>
        </div>
        {domains.every((domain) => domain.kind !== "custom") ? (
          <p className="text-2 text-text-secondary">
            {t.rich("domain.buyDomain", {
              zone: LINK_ZONE,
              shop: (chunks) => (
                <a href={DOMAIN_SHOP_URL} target="_blank" rel="noreferrer" className="text-primary">
                  {chunks}
                </a>
              ),
            })}
          </p>
        ) : null}
        {looseDomains.length > 0 ? (
          <div className="space-y-2">{looseDomains.map(addedHost)}</div>
        ) : null}
        <div className="space-y-2 text-2 text-text-secondary">
          <p className="font-medium text-text-primary">{t("domain.notCloudflare")}</p>
          <p>{t("domain.notCloudflareRecords", { forwardHost: FORWARD_HOST })}</p>
          <p>{t("domain.notCloudflareOpen")}</p>
        </div>
      </PanelSection>
      <PanelSection title={t("links.title")} hint={t("links.hint")}>
        {notice ? <p className="text-2 text-text-secondary">{notice}</p> : null}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-3 font-medium text-text-primary">{t("links.yours")}</p>
            {composer ? null : (
              <button
                type="button"
                className="rounded-md bg-primary px-4 py-2 text-2 font-medium text-primary-foreground"
                onClick={startNew}
              >
                {t("links.newLink")}
              </button>
            )}
          </div>
          {booting ? (
            <p className="text-2 text-text-muted">{t("links.loading")}</p>
          ) : links.length === 0 ? (
            <p className="text-2 text-text-muted">{t("links.empty")}</p>
          ) : (
            links.map((link) => {
              const host = domains.find((row) => row.id === link.domainId);
              const traffic = link.traffic ?? {
                clicks: 0,
                conversions: 0,
                amount: 0,
              };
              return (
                <div key={link.id} className="border border-border rounded-lg p-3 space-y-1">
                  <p className="text-3 font-medium text-text-primary break-all">{link.publicUrl}</p>
                  <p className="text-2 text-text-muted">{link.destinationUrl}</p>
                  <p className="text-2 text-text-secondary">
                    {t("links.traffic", {
                      clicks: traffic.clicks,
                      sales: traffic.conversions,
                    })}
                    {traffic.amount ? ` ${t("links.amount", { amount: traffic.amount })}` : ""}
                  </p>
                  {host && host.status !== "active" ? (
                    <p className="text-2 text-text-muted">
                      {t("links.waitingDns", { hostname: host.hostname })}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2 text-2">
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(link.publicUrl)}
                    >
                      {t("links.copy")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void downloadQr(link.id, link.slug || link.hostname)}
                    >
                      {t("links.createQr")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrOpen((current) => (current === link.id ? null : link.id))}
                    >
                      {t("links.viewQr")}
                    </button>
                    <button type="button" onClick={() => edit(link)}>
                      {t("links.edit")}
                    </button>
                    <button type="button" onClick={() => void loadStats(link.id)}>
                      {t("links.details")}
                    </button>
                    <button type="button" onClick={() => void remove(link.id)}>
                      {t("links.delete")}
                    </button>
                  </div>
                  {qrOpen === link.id ? (
                    <div className="space-y-2 pt-2">
                      <img
                        src={link.qrImageUrl ?? qrImageUrl(link.id)}
                        alt={t("links.qrAlt")}
                        width={180}
                        height={180}
                        className="bg-gray-1 rounded-md"
                      />
                      <p className="text-2 text-text-muted break-all">
                        {t("links.qrScans", {
                          target: link.qrTarget ?? qrTarget(link.publicUrl),
                        })}
                      </p>
                    </div>
                  ) : null}
                  {link.canShare !== false ? (
                    <LinkInvite
                      linkId={link.id}
                      members={linkShares.find((row) => row.linkId === link.id)?.shares ?? []}
                      pending={
                        pendingLinkInvites.find((row) => row.linkId === link.id)?.invites ?? []
                      }
                      mint={(path) => mintInvite(path)}
                      onRemove={(userId) =>
                        changeShare(`/api/v1/links/${link.id}/shares`, {
                          userId,
                          role: null,
                        })
                      }
                      onRevoke={(inviteId) =>
                        revokeInvite(`/api/v1/links/${link.id}/invites`, inviteId)
                      }
                    />
                  ) : null}
                  <p className="text-2 text-text-muted break-all">
                    <span className="text-text-secondary">{t("links.postback")} </span>
                    {link.postbackUrl}
                  </p>
                  <p className="text-2 text-text-muted">{t("links.postbackHelp")}</p>
                  {stats[link.id] ? (
                    <div className="space-y-2 text-2 text-text-secondary">
                      <p>
                        {t("links.stats", {
                          clicks: stats[link.id].clicks,
                          visitors: stats[link.id].uniques,
                          subscribers: stats[link.id].subscribers,
                          sales: stats[link.id].conversions,
                        })}
                        {stats[link.id].amount
                          ? ` ${t("links.amount", { amount: stats[link.id].amount })}`
                          : ""}
                      </p>
                      {stats[link.id].beehiivSubscribers != null ? (
                        <p>
                          {t.rich(
                            stats[link.id].beehiivSubscribersPartial
                              ? "links.beehiivTaggedPartial"
                              : "links.beehiivTagged",
                            {
                              count: stats[link.id].beehiivSubscribers ?? 0,
                              beehiiv: richBeehiiv,
                            },
                          )}
                        </p>
                      ) : null}
                      {stats[link.id].byDevice.length > 0 ? (
                        <p>
                          {stats[link.id].byDevice
                            .map((row) =>
                              t("links.deviceRow", {
                                device: t.has(`devices.${row.device}` as never)
                                  ? t(`devices.${row.device}` as never)
                                  : row.device,
                                clicks: row.clicks,
                                sales: row.conversions,
                              }),
                            )
                            .join(" · ")}
                        </p>
                      ) : null}
                      {stats[link.id].byDay.length > 0 ? (
                        <ul className="space-y-1">
                          {stats[link.id].byDay.map((row) => (
                            <li key={row.date}>
                              {t("links.dayRow", {
                                date: row.date,
                                clicks: row.clicks,
                                subscribers: row.subscribers,
                                sales: row.conversions,
                              })}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {stats[link.id].byHour.length > 0 ? (
                        <ul className="space-y-1">
                          {stats[link.id].byHour.slice(-48).map((row) => (
                            <li key={row.hour}>
                              {t("links.hourRow", {
                                hour: `${row.hour.replace("T", " ")}:00`,
                                clicks: row.clicks,
                                sales: row.conversions,
                              })}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {stats[link.id].byCountry.length > 0 ? (
                        <p>
                          {stats[link.id].byCountry
                            .map((row) => `${row.country} ${row.clicks}`)
                            .join(" · ")}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
        {composer ? (
          <div className="space-y-2">
            <label className="text-2 text-text-muted block">
              {t("composer.domain")}
              <select
                className={inputClass}
                value={domainId}
                onChange={(e) => setDomainId(e.target.value)}
              >
                {domains
                  .filter(
                    (domain) =>
                      domain.kind !== "platform" &&
                      (editingId
                        ? domain.canManage !== false || domain.canEdit !== false
                        : domain.canEdit !== false),
                  )
                  .map((domain) => (
                    <option key={domain.id} value={domain.id}>
                      {domain.hostname}
                      {domain.status !== "active" ? ` ${t("composer.pendingDns")}` : ""}
                    </option>
                  ))}
              </select>
              {selectedDomain && selectedDomain.status !== "active" ? (
                <span className="block mt-1">{t("composer.dnsPending")}</span>
              ) : null}
            </label>
            <label className="text-2 text-text-muted block">
              {t("composer.shortCode")}
              <input
                className={inputClass}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder={t("composer.optionalLower")}
              />
              <span className="block mt-1">
                https://{selectedHost}
                {slug.trim() ? `/${slug.trim()}` : ""}
              </span>
              <span className="block mt-1">{t("composer.slugBlank")}</span>
            </label>
            <label className="text-2 text-text-muted block">
              {t("composer.sendsTo")}
              <input
                className={inputClass}
                value={destinationUrl}
                onChange={(e) => {
                  setDestinationUrl(e.target.value);
                  setAffiliateId("");
                  setAffiliatePageId("");
                }}
                onBlur={() => void checkFrame(destinationUrl, setFrameNote)}
                placeholder="https://"
              />
            </label>
            {frameNote ? <p className="text-2 text-text-muted">{frameNote}</p> : null}
            {affiliates.length > 0 ? (
              <>
                <label className="text-2 text-text-muted block">
                  {t("composer.affiliateProgram")}
                  <select
                    className={inputClass}
                    value={affiliateId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setAffiliateId(id);
                      const found = affiliates.find((row) => row.id === id);
                      const page = found?.pages[0];
                      setAffiliatePageId(page?.id ?? (found ? "primary" : ""));
                      if (found) setDestinationUrl(page?.url || found.url);
                    }}
                  >
                    <option value="">{t("composer.orTypeUrl")}</option>
                    {affiliates.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                  </select>
                </label>
                {affiliatePages.length > 0 ? (
                  <label className="text-2 text-text-muted block">
                    {t("composer.landingPage")}
                    <select
                      className={inputClass}
                      value={
                        affiliatePages.some((page) => page.id === affiliatePageId)
                          ? affiliatePageId
                          : affiliatePages[0]?.id
                      }
                      onChange={(e) => {
                        const page = affiliatePages.find((row) => row.id === e.target.value);
                        setAffiliatePageId(e.target.value);
                        if (page) setDestinationUrl(page.url);
                      }}
                    >
                      {affiliatePages.map((page) => (
                        <option key={page.id} value={page.id}>
                          {page.label || t("composer.landingPage")}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </>
            ) : null}
            <label className="text-2 text-text-muted flex items-center gap-2">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              {t("composer.enabled")}
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                className={`px-2 py-1 text-2 rounded-md ${mode === "redirect" ? "bg-primary text-primary-foreground" : "border border-border"}`}
                onClick={() => setMode("redirect")}
              >
                {t("composer.redirect")}
              </button>
              <button
                type="button"
                className={`px-2 py-1 text-2 rounded-md ${mode === "bonus" ? "bg-primary text-primary-foreground" : "border border-border"}`}
                onClick={() => setMode("bonus")}
              >
                {t("composer.bonusPage")}
              </button>
            </div>
            <div className="space-y-2">
              <p className="text-2 text-text-muted">{t("composer.pixelsHint")}</p>
              {pixels.map((pixel, index) => (
                <div key={pixel.key} className="flex gap-2">
                  <select
                    className={inputClass}
                    value={pixel.provider}
                    onChange={(e) =>
                      setPixels((rows) =>
                        rows.map((row, i) =>
                          i === index
                            ? {
                                ...row,
                                provider: e.target.value as PixelProvider,
                              }
                            : row,
                        ),
                      )
                    }
                  >
                    {PIXELS.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.label}
                      </option>
                    ))}
                  </select>
                  <input
                    className={inputClass}
                    value={pixel.pixelId}
                    placeholder={t("composer.pixelId")}
                    onChange={(e) =>
                      setPixels((rows) =>
                        rows.map((row, i) =>
                          i === index ? { ...row, pixelId: e.target.value } : row,
                        ),
                      )
                    }
                  />
                  {pixel.provider === "google_ads" ? (
                    <input
                      className={inputClass}
                      value={pixel.label}
                      placeholder={t("composer.conversionLabel")}
                      onChange={(e) =>
                        setPixels((rows) =>
                          rows.map((row, i) =>
                            i === index ? { ...row, label: e.target.value } : row,
                          ),
                        )
                      }
                    />
                  ) : null}
                  <button
                    type="button"
                    className="text-2 text-text-muted shrink-0 px-2"
                    aria-label={t("composer.removePixel")}
                    onClick={() => setPixels((rows) => rows.filter((_, i) => i !== index))}
                  >
                    ×
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="text-2 text-primary"
                onClick={() =>
                  setPixels((rows) => [
                    ...rows,
                    {
                      key: `${Date.now()}`,
                      provider: "meta",
                      pixelId: "",
                      label: "",
                    },
                  ])
                }
              >
                {t("composer.addPixel")}
              </button>
            </div>
            {mode === "bonus" ? (
              <div className="space-y-2">
                <input
                  className={inputClass}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t("composer.headline")}
                />
                <textarea
                  className={inputClass}
                  value={intro}
                  onChange={(e) => setIntro(e.target.value)}
                  placeholder={t("composer.introPlaceholder")}
                  rows={3}
                />
                <input
                  className={inputClass}
                  value={shareImageUrl}
                  onChange={(e) => setShareImageUrl(e.target.value)}
                  placeholder={t("composer.shareImage")}
                />
                <textarea
                  className={inputClass}
                  value={disclosure}
                  onChange={(e) => setDisclosure(e.target.value)}
                  placeholder={t("composer.disclosurePlaceholder")}
                  rows={2}
                />
                {cards.map((card, index) => (
                  <div key={card.key} className="space-y-1 border border-border rounded-lg p-2">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="text-2"
                        onClick={() =>
                          setCards((rows) =>
                            rows.map((row, i) =>
                              i === index
                                ? {
                                    ...row,
                                    kind: row.kind === "link" ? "text" : "link",
                                  }
                                : row,
                            ),
                          )
                        }
                      >
                        {card.kind === "link" ? t("composer.cardLink") : t("composer.cardText")}
                      </button>
                      <button
                        type="button"
                        className="text-2 text-text-muted"
                        onClick={() => setCards((rows) => rows.filter((_, i) => i !== index))}
                      >
                        {t("composer.remove")}
                      </button>
                    </div>
                    <input
                      className={inputClass}
                      value={card.title}
                      placeholder={t("composer.cardTitle")}
                      onChange={(e) =>
                        setCards((rows) =>
                          rows.map((row, i) =>
                            i === index ? { ...row, title: e.target.value } : row,
                          ),
                        )
                      }
                    />
                    <input
                      className={inputClass}
                      value={card.body}
                      placeholder={t("composer.cardText")}
                      onChange={(e) =>
                        setCards((rows) =>
                          rows.map((row, i) =>
                            i === index ? { ...row, body: e.target.value } : row,
                          ),
                        )
                      }
                    />
                    <input
                      className={inputClass}
                      value={card.imageUrl}
                      placeholder={t("composer.cardPhoto")}
                      onChange={(e) =>
                        setCards((rows) =>
                          rows.map((row, i) =>
                            i === index ? { ...row, imageUrl: e.target.value } : row,
                          ),
                        )
                      }
                    />
                    <input
                      className={inputClass}
                      value={card.videoUrl}
                      placeholder={t("composer.cardVideo")}
                      onChange={(e) =>
                        setCards((rows) =>
                          rows.map((row, i) =>
                            i === index ? { ...row, videoUrl: e.target.value } : row,
                          ),
                        )
                      }
                    />
                    {card.kind === "link" ? (
                      <>
                        <input
                          className={inputClass}
                          value={card.url}
                          placeholder="https://"
                          onChange={(e) =>
                            setCards((rows) =>
                              rows.map((row, i) =>
                                i === index ? { ...row, url: e.target.value } : row,
                              ),
                            )
                          }
                          onBlur={() =>
                            void checkFrame(card.url, (note) =>
                              setCards((rows) =>
                                rows.map((row, i) =>
                                  i === index ? { ...row, frameNote: note } : row,
                                ),
                              ),
                            )
                          }
                        />
                        <select
                          className={inputClass}
                          value={card.openIn}
                          onChange={(e) =>
                            setCards((rows) =>
                              rows.map((row, i) =>
                                i === index
                                  ? {
                                      ...row,
                                      openIn: e.target.value as Card["openIn"],
                                    }
                                  : row,
                              ),
                            )
                          }
                        >
                          <option value="iframe">{t("composer.openInFrame")}</option>
                          <option value="page">{t("composer.openInPage")}</option>
                          <option value="tab">{t("composer.openInTab")}</option>
                        </select>
                        {card.frameNote ? (
                          <p className="text-2 text-text-muted">{card.frameNote}</p>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                ))}
                <button
                  type="button"
                  className="text-2 text-primary"
                  onClick={() =>
                    setCards((rows) => [
                      ...rows,
                      {
                        key: `${Date.now()}`,
                        kind: "link",
                        title: "",
                        body: "",
                        url: "",
                        imageUrl: "",
                        videoUrl: "",
                        openIn: "iframe",
                        frameNote: "",
                      },
                    ])
                  }
                >
                  {t("composer.addCard")}
                </button>
                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-2 text-text-primary">{t("composer.socialLinks")}</p>
                  <p className="text-2 text-text-muted">{t("composer.socialHint")}</p>
                  <select
                    className={inputClass}
                    value={socialStyle}
                    onChange={(e) => setSocialStyle(e.target.value as SocialStyle)}
                  >
                    <option value="logos">{t("composer.socialLogos")}</option>
                    <option value="logos_names">{t("composer.socialLogosNames")}</option>
                    <option value="avatars_names">{t("composer.socialAvatarsNames")}</option>
                  </select>
                  {socials.map((row, index) => (
                    <div key={row.key} className="space-y-1 border border-border rounded-lg p-2">
                      <div className="flex gap-2">
                        <select
                          className={inputClass}
                          value={row.platform}
                          onChange={(e) =>
                            setSocials((rows) =>
                              rows.map((item, i) =>
                                i === index
                                  ? {
                                      ...item,
                                      platform: e.target.value as SocialPlatform,
                                    }
                                  : item,
                              ),
                            )
                          }
                        >
                          {SOCIAL_PLATFORMS.map(([id, label]) => (
                            <option key={id} value={id}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="text-2 text-text-muted"
                          onClick={() => setSocials((rows) => rows.filter((_, i) => i !== index))}
                        >
                          {t("composer.remove")}
                        </button>
                      </div>
                      <input
                        className={inputClass}
                        value={row.url}
                        placeholder="https://"
                        onChange={(e) =>
                          setSocials((rows) =>
                            rows.map((item, i) =>
                              i === index ? { ...item, url: e.target.value } : item,
                            ),
                          )
                        }
                      />
                      {socialStyle !== "logos" ? (
                        <input
                          className={inputClass}
                          value={row.name}
                          placeholder={t("composer.accountName")}
                          onChange={(e) =>
                            setSocials((rows) =>
                              rows.map((item, i) =>
                                i === index ? { ...item, name: e.target.value } : item,
                              ),
                            )
                          }
                        />
                      ) : null}
                      {socialStyle === "avatars_names" ? (
                        <input
                          className={inputClass}
                          value={row.imageUrl}
                          placeholder={t("composer.accountLogo")}
                          onChange={(e) =>
                            setSocials((rows) =>
                              rows.map((item, i) =>
                                i === index ? { ...item, imageUrl: e.target.value } : item,
                              ),
                            )
                          }
                        />
                      ) : null}
                    </div>
                  ))}
                  <button
                    type="button"
                    className="text-2 text-primary"
                    onClick={() =>
                      setSocials((rows) => [
                        ...rows,
                        {
                          key: `${Date.now()}`,
                          platform: "youtube",
                          url: "",
                          name: "",
                          imageUrl: "",
                        },
                      ])
                    }
                  >
                    {t("composer.addSocial")}
                  </button>
                </div>
              </div>
            ) : null}
            <label className="text-2 text-text-muted block">
              {t("composer.password")}
              <input
                className={inputClass}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editingId ? t("composer.passwordKeep") : t("composer.optional")}
              />
            </label>
            <label className="text-2 text-text-primary flex items-center gap-2">
              <input
                type="checkbox"
                checked={optInOn}
                onChange={(e) => setOptInOn(e.target.checked)}
              />
              {t("composer.optIn")}
            </label>
            {optInOn ? (
              <div className="space-y-3 rounded-lg border border-border p-3">
                <p className="text-2 text-text-muted">{t("composer.optInDisclosure")}</p>
                <p className="text-2 text-text-muted">
                  {t.rich("composer.optInCollect", {
                    highlevel: richHighLevel,
                    beehiiv: richBeehiiv,
                  })}
                </p>
                <label className="text-2 text-text-muted block">
                  {t("composer.whatPeopleSee")}
                  <select
                    className={inputClass}
                    value={optInKind}
                    onChange={(e) => setOptInKind(e.target.value === "embed" ? "embed" : "form")}
                  >
                    <option value="form">{t("composer.kindForm")}</option>
                    <option value="embed">{t("composer.kindEmbed")}</option>
                  </select>
                </label>
                <label className="text-2 text-text-muted block">
                  {t("composer.sendSignupTo")}
                  <select
                    className={inputClass}
                    value={optInProvider}
                    onChange={(e) => {
                      setOptInProvider(e.target.value === "beehiiv" ? "beehiiv" : "highlevel");
                      setOptInTarget("");
                    }}
                  >
                    <option value="highlevel">HighLevel</option>
                    <option value="beehiiv">beehiiv</option>
                  </select>
                </label>
                {optInKind === "embed" ? (
                  <>
                    <label className="text-2 text-text-muted block">
                      {t("composer.subscribePage")}
                      <input
                        className={inputClass}
                        value={optInEmbed}
                        placeholder="https://"
                        onChange={(e) => setOptInEmbed(e.target.value)}
                      />
                      <span className="block mt-1">
                        {t.rich("composer.subscribePageHint", {
                          beehiiv: richBeehiiv,
                          sparkloop: richSparkloop,
                        })}
                      </span>
                    </label>
                    {optInProvider === "beehiiv" && audience?.beehiiv.connected ? (
                      <label className="text-2 text-text-muted block">
                        {t("composer.beehiivPublication")}
                        <select
                          className={inputClass}
                          value={optInTarget}
                          onChange={(e) => setOptInTarget(e.target.value)}
                        >
                          <option value="">{t("composer.choosePublication")}</option>
                          {audience.beehiiv.publications.map((row) => (
                            <option key={row.id} value={row.id}>
                              {row.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : null}
                  </>
                ) : optInProvider === "beehiiv" ? (
                  <div className="space-y-2">
                    {audience?.beehiiv.connected ? (
                      <label className="text-2 text-text-muted block">
                        {t("composer.publication")}
                        <select
                          className={inputClass}
                          value={optInTarget}
                          onChange={(e) => setOptInTarget(e.target.value)}
                        >
                          <option value="">{t("composer.choosePublication")}</option>
                          {audience.beehiiv.publications.map((row) => (
                            <option key={row.id} value={row.id}>
                              {row.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <div className="space-y-2">
                        <label className="text-2 text-text-muted block">
                          {t("composer.beehiivKey")}
                          <input
                            className={inputClass}
                            type="password"
                            value={beehiivKey}
                            onChange={(e) => setBeehiivKey(e.target.value)}
                          />
                        </label>
                        <button
                          type="button"
                          className="rounded-md bg-primary px-3 py-1.5 text-2 text-primary-foreground"
                          disabled={busy}
                          onClick={() => void connectAudience("beehiiv")}
                        >
                          {t("composer.saveBeehiivKey")}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(audience?.highlevel.locations.length ?? 0) > 0 ? (
                      <>
                        <label className="text-2 text-text-muted block">
                          {t("composer.subAccount")}
                          <select
                            className={inputClass}
                            value={optInTarget}
                            onChange={(e) => setOptInTarget(e.target.value)}
                          >
                            <option value="">{t("composer.chooseSubAccount")}</option>
                            {audience?.highlevel.locations.map((row) => (
                              <option key={row.id} value={row.id}>
                                {row.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      </>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-2 text-text-muted">
                          {t.rich("composer.connectHighLevelHint", {
                            highlevel: richHighLevel,
                          })}
                        </p>
                        <label className="text-2 text-text-muted block">
                          {t("composer.apiToken")}
                          <input
                            className={inputClass}
                            type="password"
                            value={hlToken}
                            onChange={(e) => setHlToken(e.target.value)}
                          />
                        </label>
                        <label className="text-2 text-text-muted block">
                          {t("composer.subAccountId")}
                          <input
                            className={inputClass}
                            value={hlLocation}
                            onChange={(e) => setHlLocation(e.target.value)}
                          />
                        </label>
                        <button
                          type="button"
                          className="rounded-md bg-primary px-3 py-1.5 text-2 text-primary-foreground"
                          disabled={busy}
                          onClick={() => void connectAudience("highlevel")}
                        >
                          {t("composer.saveHighLevelToken")}
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {optInKind === "form" && optInTarget ? (
                  <div className="space-y-2">
                    <p className="text-2 text-text-primary">{t("composer.fieldsToAsk")}</p>
                    {(optInProvider === "highlevel"
                      ? [
                          { id: "first_name", label: t("composer.firstName") },
                          { id: "last_name", label: t("composer.lastName") },
                          { id: "phone", label: t("composer.phone") },
                          ...optInCustom,
                        ]
                      : optInCustom
                    ).map((field) => (
                      <label
                        key={field.id}
                        className="text-2 text-text-muted flex items-center gap-2"
                      >
                        <input
                          type="checkbox"
                          checked={optInFields.includes(field.id)}
                          onChange={(e) =>
                            setOptInFields((rows) =>
                              e.target.checked
                                ? [...rows, field.id]
                                : rows.filter((row) => row !== field.id),
                            )
                          }
                        />
                        {field.label}
                      </label>
                    ))}
                    <p className="text-2 text-text-muted">
                      {t.rich("composer.fieldsHint", {
                        highlevel: richHighLevel,
                        beehiiv: richBeehiiv,
                      })}
                    </p>
                  </div>
                ) : null}
                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-2 text-text-primary">
                    <ProductLink href={SPARKLOOP_URL}>SparkLoop</ProductLink>
                  </p>
                  <p className="text-2 text-text-muted">
                    {t.rich("composer.sparkloopHint", { sparkloop: richSparkloop })}
                  </p>
                  <label className="text-2 text-text-muted block">
                    {t.rich("composer.sparkloopScript", { sparkloop: richSparkloop })}
                    <textarea
                      className={inputClass}
                      rows={4}
                      value={sparkloopScript}
                      placeholder={t("composer.sparkloopScriptPlaceholder")}
                      onChange={(e) => setSparkloopScript(e.target.value)}
                    />
                  </label>
                  <label className="text-2 text-text-muted block">
                    {t.rich("composer.sparkloopRedirect", { sparkloop: richSparkloop })}
                    <input
                      className={inputClass}
                      value={sparkloopUrl}
                      placeholder="https://upscribe.page/..."
                      onChange={(e) => setSparkloopUrl(e.target.value)}
                    />
                  </label>
                </div>
              </div>
            ) : null}
            {mode === "bonus" || (optInOn && optInKind === "form") ? (
              <div className="space-y-3 rounded-lg border border-border p-3">
                <label className="text-2 text-text-primary flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={styleOn}
                    onChange={(e) => setStyleOn(e.target.checked)}
                  />
                  {t("composer.styleThisPage")}
                </label>
                <p className="text-2 text-text-muted">
                  {t.rich("composer.styleHint", {
                    highlevel: richHighLevel,
                    beehiiv: richBeehiiv,
                  })}
                </p>
                {styleOn ? (
                  <div className="space-y-3">
                    <label className="text-2 text-text-muted block">
                      {t("composer.startFromBrandGuide")}
                      <select
                        className={inputClass}
                        value={styleSource}
                        onChange={(e) => {
                          setStyleSource(e.target.value);
                          const guide = brandGuides.find((row) => row.id === e.target.value);
                          if (guide) setPageTheme(guide.theme);
                        }}
                      >
                        <option value="">
                          {brandGuides.length > 0
                            ? t("composer.chooseBrandGuide")
                            : t("composer.noBrandGuides")}
                        </option>
                        {brandGuides.map((guide) => (
                          <option key={guide.id} value={guide.id}>
                            {guide.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          "background",
                          "text",
                          "muted",
                          "card",
                          "border",
                          "button",
                          "buttonText",
                        ] as const
                      ).map((key) => (
                        <label
                          key={key}
                          className="text-2 text-text-muted flex items-center justify-between gap-2"
                        >
                          {t(`composer.colors.${key}`)}
                          <input
                            type="color"
                            value={pageTheme[key]}
                            onChange={(e) =>
                              setPageTheme((theme) => ({
                                ...theme,
                                [key]: e.target.value,
                              }))
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <label className="text-2 text-text-muted block">
                      {t("composer.headingFont")}
                      <select
                        className={inputClass}
                        value={pageTheme.headingFont}
                        onChange={(e) =>
                          setPageTheme((theme) => ({
                            ...theme,
                            headingFont: e.target.value,
                          }))
                        }
                      >
                        {PAGE_FONTS.map((font) => (
                          <option key={font} value={font}>
                            {font}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-2 text-text-muted block">
                      {t("composer.headingSize")}
                      <input
                        className={inputClass}
                        type="number"
                        min={14}
                        max={64}
                        value={pageTheme.headingSize}
                        onChange={(e) =>
                          setPageTheme((theme) => ({
                            ...theme,
                            headingSize: Number(e.target.value) || 24,
                          }))
                        }
                      />
                    </label>
                    <label className="text-2 text-text-muted block">
                      {t("composer.bodyFont")}
                      <select
                        className={inputClass}
                        value={pageTheme.bodyFont}
                        onChange={(e) =>
                          setPageTheme((theme) => ({
                            ...theme,
                            bodyFont: e.target.value,
                          }))
                        }
                      >
                        {PAGE_FONTS.map((font) => (
                          <option key={font} value={font}>
                            {font}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-2 text-text-muted block">
                      {t("composer.bodySize")}
                      <input
                        className={inputClass}
                        type="number"
                        min={12}
                        max={28}
                        value={pageTheme.bodySize}
                        onChange={(e) =>
                          setPageTheme((theme) => ({
                            ...theme,
                            bodySize: Number(e.target.value) || 16,
                          }))
                        }
                      />
                    </label>
                  </div>
                ) : null}
              </div>
            ) : null}
            <label className="text-2 text-text-primary flex items-center gap-2">
              <input
                type="checkbox"
                checked={perDevice}
                onChange={(e) => setPerDevice(e.target.checked)}
              />
              {t("composer.perDevice")}
            </label>
            {perDevice ? (
              <div className="space-y-3 rounded-lg border border-border p-3">
                {DEVICE_NAMES.map((device) => (
                  <div key={device} className="space-y-2">
                    <label className="text-2 text-text-primary block">
                      {t(`devices.${device}`)}
                      <input
                        className={inputClass}
                        value={devices[device].url}
                        placeholder="https://"
                        onChange={(e) =>
                          setDevices((rows) => ({
                            ...rows,
                            [device]: {
                              ...rows[device],
                              url: e.target.value,
                            },
                          }))
                        }
                      />
                    </label>
                    <label className="text-2 text-text-muted flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={deviceLimit[device]}
                        onChange={(e) =>
                          setDeviceLimit((rows) => ({
                            ...rows,
                            [device]: e.target.checked,
                          }))
                        }
                      />
                      {t("composer.deviceLimit")}
                    </label>
                    {deviceLimit[device] ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-4 text-2 text-text-muted">
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name={`device-limit-${device}`}
                              checked={devices[device].limitMode === "date"}
                              onChange={() =>
                                setDevices((rows) => ({
                                  ...rows,
                                  [device]: {
                                    ...rows[device],
                                    limitMode: "date",
                                  },
                                }))
                              }
                            />
                            {t("composer.untilDate")}
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name={`device-limit-${device}`}
                              checked={devices[device].limitMode === "span"}
                              onChange={() =>
                                setDevices((rows) => ({
                                  ...rows,
                                  [device]: {
                                    ...rows[device],
                                    limitMode: "span",
                                  },
                                }))
                              }
                            />
                            {t("composer.afterTime")}
                          </label>
                        </div>
                        {devices[device].limitMode === "span" ? (
                          <div className="space-y-1">
                            <div className="flex gap-2">
                              <input
                                className={inputClass}
                                type="number"
                                min={1}
                                max={999}
                                value={devices[device].amount}
                                onChange={(e) =>
                                  setDevices((rows) => ({
                                    ...rows,
                                    [device]: {
                                      ...rows[device],
                                      amount: e.target.value,
                                    },
                                  }))
                                }
                              />
                              <select
                                className={inputClass}
                                value={devices[device].unit}
                                onChange={(e) =>
                                  setDevices((rows) => ({
                                    ...rows,
                                    [device]: {
                                      ...rows[device],
                                      unit: e.target.value as ExpireUnit,
                                    },
                                  }))
                                }
                              >
                                <option value="hours">{t("composer.units.hours")}</option>
                                <option value="days">{t("composer.units.days")}</option>
                                <option value="weeks">{t("composer.units.weeks")}</option>
                                <option value="months">{t("composer.units.months")}</option>
                              </select>
                            </div>
                            <p className="text-2 text-text-muted">{t("composer.deviceSpanHint")}</p>
                          </div>
                        ) : (
                          <label className="text-2 text-text-muted block">
                            {t("composer.useUntil")}
                            <input
                              className={inputClass}
                              type="datetime-local"
                              value={devices[device].expiresAt}
                              onChange={(e) =>
                                setDevices((rows) => ({
                                  ...rows,
                                  [device]: {
                                    ...rows[device],
                                    expiresAt: e.target.value,
                                  },
                                }))
                              }
                            />
                            <span className="block mt-1">{t("composer.deviceDateHint")}</span>
                          </label>
                        )}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
            <label className="text-2 text-text-primary flex items-center gap-2">
              <input
                type="checkbox"
                checked={expires}
                onChange={(e) => setExpires(e.target.checked)}
              />
              {t("composer.expires")}
            </label>
            {expires ? (
              <div className="space-y-3 rounded-lg border border-border p-3">
                <div className="flex flex-wrap gap-4 text-2 text-text-primary">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="expire-mode"
                      checked={expireMode === "after"}
                      onChange={() => setExpireMode("after")}
                    />
                    {t("composer.afterTime")}
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="expire-mode"
                      checked={expireMode === "on"}
                      onChange={() => setExpireMode("on")}
                    />
                    {t("composer.onDate")}
                  </label>
                </div>
                {expireMode === "after" ? (
                  <div className="space-y-1">
                    <div className="flex gap-2">
                      <input
                        className={inputClass}
                        type="number"
                        min={1}
                        max={999}
                        value={expireAmount}
                        onChange={(e) => setExpireAmount(e.target.value)}
                      />
                      <select
                        className={inputClass}
                        value={expireUnit}
                        onChange={(e) => setExpireUnit(e.target.value as ExpireUnit)}
                      >
                        <option value="hours">{t("composer.units.hours")}</option>
                        <option value="days">{t("composer.units.days")}</option>
                        <option value="weeks">{t("composer.units.weeks")}</option>
                        <option value="months">{t("composer.units.months")}</option>
                      </select>
                    </div>
                    <p className="text-2 text-text-muted">{t("composer.expireSpanHint")}</p>
                  </div>
                ) : (
                  <label className="text-2 text-text-muted block">
                    {t("composer.expiresOn")}
                    <input
                      className={inputClass}
                      type="datetime-local"
                      value={expiresAt}
                      onChange={(e) => setExpiresAt(e.target.value)}
                    />
                  </label>
                )}
                <label className="text-2 text-text-muted block">
                  {t("composer.afterExpires")}
                  <input
                    className={inputClass}
                    value={expiredUrl}
                    placeholder="https://"
                    onChange={(e) => setExpiredUrl(e.target.value)}
                  />
                  <span className="block mt-1">{t("composer.expiredBlank")}</span>
                </label>
              </div>
            ) : null}
            <div className="space-y-2 rounded-lg border border-border p-3">
              <p className="text-2 font-medium text-text-primary">{t("composer.webhooksTitle")}</p>
              <p className="text-2 text-text-muted">
                {t.rich("composer.webhooksHint", { highlevel: richHighLevel })}
              </p>
              {(
                [
                  "all",
                  "mobile",
                  "tablet",
                  "desktop",
                  "agent",
                  "subscription",
                  "conversion",
                ] as const
              ).map((key) => (
                <label key={key} className="text-2 text-text-muted block">
                  {t(`composer.webhooks.${key}`)}
                  <input
                    className={inputClass}
                    value={webhooks[key]}
                    placeholder="https://"
                    onChange={(e) =>
                      setWebhooks((rows) => ({
                        ...rows,
                        [key]: e.target.value,
                      }))
                    }
                  />
                </label>
              ))}
            </div>
            {error ? (
              <p className="text-2 text-red-11">{translateDomainError(error, tDomainError)}</p>
            ) : null}
            {accountSession ? null : termsAccepted ? (
              <p className="text-2 text-text-muted">
                {t.rich("composer.termsCovered", { terms: richTerms })}
              </p>
            ) : (
              <label className="text-2 text-text-primary flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={termsChecked}
                  onChange={(e) => setTermsChecked(e.target.checked)}
                />
                <span>{t.rich("composer.termsAgree", { terms: richTerms })}</span>
              </label>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                className="rounded-md bg-primary px-4 py-2 text-2 font-medium text-primary-foreground"
                onClick={() => void save()}
              >
                {editingId ? t("composer.saveLink") : t("composer.createLink")}
              </button>
              <button type="button" className="text-2" onClick={cancelComposer}>
                {t("composer.cancel")}
              </button>
            </div>
          </div>
        ) : null}
      </PanelSection>
      {programs.length > 0 ? (
        <PanelSection title={t("programs.title")} hint={t("programs.hint")}>
          <div className="space-y-3">
            {programs.map((program) => (
              <div key={program.id} className="text-2 text-text-muted space-y-1">
                <p className="text-text-primary">{program.name}</p>
                {program.commission_text ? <p>{program.commission_text}</p> : null}
                {program.tier_note ? <p>{program.tier_note}</p> : null}
                <button
                  type="button"
                  className="text-primary"
                  onClick={() => {
                    reset();
                    setComposer(true);
                    setNotice(null);
                    setDestinationUrl(program.offer_url || program.signup_url);
                    setMode("bonus");
                    setIntro(program.blurb ?? "");
                  }}
                >
                  {t("programs.createLink")}
                </button>
              </div>
            ))}
          </div>
        </PanelSection>
      ) : null}
      <AccountTokenSection initialApiToken={initialApiToken} />
    </div>
  );
}
