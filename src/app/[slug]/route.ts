import { cookies, headers } from "@/compat/next-headers";
import { after, type NextRequest, NextResponse } from "@/compat/next-server";
import { signState, verifyState } from "@/lib/auth/signing";
import { withIncomingUtm } from "@/lib/short-links/attribution";
import { audienceFields } from "@/lib/short-links/audience";
import { expiresAtFromSpan } from "@/lib/short-links/expiry";
import { linkGroupForHost } from "@/lib/short-links/hosts";
import { bonusFrames, passwordPage, statusPage, visitPage } from "@/lib/short-links/html";
import {
  optInEmbedPage,
  optInFormPage,
  optInFromRow,
  sparkloopContinuePage,
  sparkloopNextUrl,
  sparkloopPageScript,
} from "@/lib/short-links/opt-in";
import { completeOptIn } from "@/lib/short-links/opt-in-submit";
import { pageThemeFromRow } from "@/lib/short-links/page-theme";
import { verifyLinkPassword } from "@/lib/short-links/password";
import {
  classifyDevice,
  cleanSlug,
  destinationHost,
  isBlockedHost,
  isKnownNonLinkHost,
  mergeDestinationUrl,
  normalizeHost,
  pickDestination,
  visitKind,
} from "@/lib/short-links/rules";
import { blockedHostnames, loadPublicLink, recordClick } from "@/lib/short-links/store";
import {
  readVisitStamp,
  type VisitMemory,
  visitDeviceStorageKey,
  visitorContinueHtml,
  visitorCookieMaxAge,
  visitorMemoryScript,
  visitorProbeHtml,
  visitorWindowEnded,
  visitStorageKey,
} from "@/lib/short-links/visitor-expiry";
import { clientIp, deliverWebhooks, type LinkWebhookPayload } from "@/lib/short-links/webhooks";
import { getServiceSupabase } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

function html(body: string, status = 200): NextResponse {
  return new NextResponse(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function referrerHost(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

async function optInOk(linkId: string): Promise<boolean> {
  const raw = (await cookies()).get(`ec_slo_${linkId}`)?.value;
  const payload = verifyState<{ linkId?: string }>(raw);
  return Boolean(payload && payload.linkId === linkId);
}

async function passwordOk(linkId: string, passwordHash: string): Promise<boolean> {
  const jar = await cookies();
  const raw = jar.get(`ec_slp_${linkId}`)?.value;
  const payload = verifyState<{ linkId?: string; ph?: string }>(raw);
  return Boolean(payload && payload.linkId === linkId && payload.ph === passwordHash.slice(-16));
}

export async function renderVisit(request: NextRequest, slug: string): Promise<NextResponse> {
  const headerList = await headers();
  const host = headerList.get("host") ?? "";
  if (isKnownNonLinkHost(host)) {
    return new NextResponse("Not found", { status: 404 });
  }
  const group = await linkGroupForHost(host);
  if (!group) return new NextResponse("Not found", { status: 404 });
  const cleaned = cleanSlug(slug);
  if (cleaned === null) return new NextResponse("Not found", { status: 404 });
  const link = await loadPublicLink(group, cleaned);
  if (!link) return new NextResponse("Not found", { status: 404 });

  const supabase = getServiceSupabase();
  const blocked = await blockedHostnames(supabase);
  const chosenHost = destinationHost(link.row.destination_url);
  if (!link.row.enabled || (chosenHost && isBlockedHost(chosenHost, blocked))) {
    return html(statusPage("This link is unavailable", "The owner has turned this link off."));
  }

  const device = classifyDevice(headerList.get("user-agent") ?? "");
  const incomingEarly = request.nextUrl.searchParams;
  const now = Date.now();
  const ttlAmount = link.row.visit_ttl_amount;
  const ttlUnit = link.row.visit_ttl_unit;
  const storageKey = visitStorageKey(link.row.id);
  const deviceTtl = link.devices.find((row) => row.device === device)?.visitTtl ?? null;
  const deviceKey = deviceTtl ? visitDeviceStorageKey(link.row.id, device) : null;
  const cookieJar = await cookies();
  const probes: Array<{ storageKey: string; param: string }> = [];
  const resolveStamp = (
    key: string,
    param: string,
    stampDevice: string | null,
  ): { first: number; token: string } | null => {
    const fromCookie = readVisitStamp(cookieJar.get(key)?.value, link.row.id, now, stampDevice);
    const queryToken = incomingEarly.get(param);
    if (!fromCookie && queryToken == null) {
      probes.push({ storageKey: key, param });
      return null;
    }
    const fromQuery =
      queryToken && queryToken !== "new"
        ? readVisitStamp(queryToken, link.row.id, now, stampDevice)
        : null;
    const first = (fromCookie ?? fromQuery)?.first ?? now;
    return {
      first,
      token: signState({
        linkId: link.row.id,
        first,
        ...(stampDevice ? { device: stampDevice } : {}),
      }),
    };
  };
  const linkStamp = ttlAmount && ttlUnit ? resolveStamp(storageKey, "ec_visit", null) : null;
  const deviceStamp = deviceKey ? resolveStamp(deviceKey, "ec_dvisit", device) : null;
  if (probes.length > 0) return html(visitorProbeHtml(probes));
  const memories: Array<VisitMemory & { end: number }> = [];
  if (linkStamp && ttlAmount && ttlUnit) {
    const end = expiresAtFromSpan(linkStamp.first, ttlAmount, ttlUnit);
    memories.push({
      storageKey,
      token: linkStamp.token,
      end: end ? Date.parse(end) : now,
    });
  }
  if (deviceStamp && deviceTtl && deviceKey) {
    const end = expiresAtFromSpan(deviceStamp.first, deviceTtl.amount, deviceTtl.unit);
    memories.push({
      storageKey: deviceKey,
      token: deviceStamp.token,
      end: end ? Date.parse(end) : now,
    });
  }
  const memoryScript = () =>
    memories.length
      ? visitorMemoryScript(
          memories.map((row) => ({
            storageKey: row.storageKey,
            token: row.token,
          })),
        )
      : "";
  const visitorExpired = Boolean(
    linkStamp &&
    ttlAmount &&
    ttlUnit &&
    visitorWindowEnded(linkStamp.first, now, ttlAmount, ttlUnit),
  );
  const deviceWindowOver = Boolean(
    deviceStamp &&
    deviceTtl &&
    visitorWindowEnded(deviceStamp.first, now, deviceTtl.amount, deviceTtl.unit),
  );
  const rules = deviceWindowOver
    ? link.devices.map((rule) =>
        rule.device === device ? { ...rule, expiresAt: new Date(0).toISOString() } : rule,
      )
    : link.devices;
  const picked = visitorExpired
    ? {
        status: "expired" as const,
        url: link.row.expired_destination_url,
      }
    : pickDestination({
        now,
        linkExpiresAt: link.row.expires_at,
        expiredDestinationUrl: link.row.expired_destination_url,
        destinationUrl: link.row.destination_url,
        device,
        rules,
      });
  const visitUrl = picked.url;
  const remember = (response: NextResponse) => {
    for (const memory of memories) {
      response.cookies.set(memory.storageKey, memory.token, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: visitorCookieMaxAge(memory.end, Date.now()),
        secure: request.nextUrl.protocol === "https:",
      });
    }
    return response;
  };
  if (!visitUrl) {
    const page =
      statusPage("This link has expired", "This link is no longer available.") + memoryScript();
    return remember(html(page));
  }
  const pickedHost = destinationHost(visitUrl);
  if (pickedHost && isBlockedHost(pickedHost, blocked)) {
    return html(statusPage("This link is unavailable", "The owner has turned this link off."));
  }
  if (link.row.password_hash && !(await passwordOk(link.row.id, link.row.password_hash))) {
    return html(passwordPage(cleaned));
  }
  const optIn = optInFromRow(link.row);
  if (optIn.mode === "form" && !(await optInOk(link.row.id))) {
    const labels: Record<string, string> = {};
    if (optIn.provider && optIn.targetId) {
      const fields = await audienceFields(
        supabase,
        link.row.owner_user_id,
        optIn.provider,
        optIn.targetId,
      );
      for (const field of fields) labels[field.id] = field.label;
    }
    return html(
      optInFormPage({
        action: `${cleaned ? `/${cleaned}` : "/"}${request.nextUrl.search}`,
        fields: optIn.fields,
        customLabels: labels,
        script: optIn.sparkloopId ? sparkloopPageScript(optIn.sparkloopId) : null,
        holdOffer: Boolean(optIn.sparkloopId || optIn.sparkloopUrl),
        theme: pageThemeFromRow(link.row.page_theme),
      }),
    );
  }

  const incoming = request.nextUrl.searchParams;
  const country = headerList.get("cf-ipcountry");
  const ip = clientIp(headerList.get("cf-connecting-ip") ?? headerList.get("x-forwarded-for"));
  const userAgent = headerList.get("user-agent") ?? "";
  const cid = await recordClick({
    linkId: link.row.id,
    referrerHost: referrerHost(headerList.get("referer")),
    country,
    device,
    source: incoming.get("src") === "qr" ? "qr" : "link",
    ip: ip ?? "",
    userAgent,
  });
  incoming.delete("ec_visit");
  incoming.delete("ec_dvisit");
  const destination = mergeDestinationUrl(visitUrl, incoming, {
    ec_cid: cid,
  });
  const payload: LinkWebhookPayload = {
    event: "click",
    linkId: link.row.id,
    cid,
    device,
    country,
    ip,
    referrer: referrerHost(headerList.get("referer")),
    source: incoming.get("src") === "qr" ? "qr" : "link",
    destination,
    clickedAt: new Date().toISOString(),
    userAgent: userAgent || null,
    amount: null,
    currency: null,
    txid: null,
    fields: null,
  };
  if (link.webhooks.length > 0) after(() => deliverWebhooks(link.webhooks, payload));
  const kind = visitKind(link.row.mode, link.pixels.length);
  const sparkRaw = (await cookies()).get(`ec_sls_${link.row.id}`)?.value;
  const spark = verifyState<{ linkId?: string; email?: string }>(sparkRaw);
  if (spark && spark.linkId === link.row.id && (optIn.sparkloopId || optIn.sparkloopUrl)) {
    const next = optIn.sparkloopUrl
      ? sparkloopNextUrl(optIn.sparkloopUrl, spark.email || "")
      : null;
    const page =
      sparkloopContinuePage({
        script: optIn.sparkloopId ? sparkloopPageScript(optIn.sparkloopId) : null,
        nextUrl: next,
        destination,
        email: spark.email || "",
        theme: pageThemeFromRow(link.row.page_theme),
      }) + memoryScript();
    const response = remember(html(page));
    response.cookies.set(`ec_sls_${link.row.id}`, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return response;
  }
  if (optIn.mode === "embed" && optIn.embedUrl && picked.status !== "expired") {
    const page =
      optInEmbedPage(
        withIncomingUtm(optIn.embedUrl, incoming),
        destination,
        optIn.sparkloopId ? sparkloopPageScript(optIn.sparkloopId) : null,
      ) + memoryScript();
    return remember(html(page));
  }
  if (picked.status === "expired" || kind === "redirect") {
    if (memories.length === 0) return NextResponse.redirect(destination, 302);
    return remember(
      html(
        visitorContinueHtml(
          memories.map((row) => ({
            storageKey: row.storageKey,
            token: row.token,
          })),
          destination,
          null,
        ),
      ),
    );
  }
  const merged = (url: string) => mergeDestinationUrl(url, incoming, { ec_cid: cid });
  const framed = bonusFrames(destination, link.items, merged);
  const page =
    visitPage({
      link,
      kind,
      destination,
      cid,
      frames: kind === "bonus" ? framed.frames : [],
      cardUrls: framed.cardUrls,
      pixels: link.pixels,
      theme: pageThemeFromRow(link.row.page_theme),
    }) + memoryScript();
  return remember(html(page));
}

export async function GET(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  return renderVisit(request, slug);
}

export async function POST(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  return submitLinkPassword(request, slug);
}

export async function submitLinkPassword(
  request: NextRequest,
  slug: string,
): Promise<NextResponse> {
  const cleaned = cleanSlug(slug);
  if (cleaned === null) return new NextResponse("Not found", { status: 404 });
  const host = normalizeHost((await headers()).get("host") ?? "");
  if (isKnownNonLinkHost(host)) return new NextResponse("Not found", { status: 404 });
  const group = await linkGroupForHost(host);
  if (!group) return new NextResponse("Not found", { status: 404 });
  const link = await loadPublicLink(group, cleaned);
  if (!link) return new NextResponse("Not found", { status: 404 });
  const form = await request.formData();
  if (link.row.password_hash && !(await passwordOk(link.row.id, link.row.password_hash))) {
    if (form.get("opt_in") === "1") return html(passwordPage(cleaned));
    const password = String(form.get("password") ?? "");
    if (!verifyLinkPassword(password, link.row.password_hash)) {
      return html(passwordPage(cleaned), 401);
    }
    const response = NextResponse.redirect(
      new URL(`${cleaned ? `/${cleaned}` : "/"}${request.nextUrl.search}`, request.url),
      303,
    );
    try {
      response.cookies.set(
        `ec_slp_${link.row.id}`,
        signState({
          linkId: link.row.id,
          ph: link.row.password_hash.slice(-16),
        }),
        {
          httpOnly: true,
          sameSite: "lax",
          path: "/",
          maxAge: 60 * 60 * 24 * 30,
          secure: request.nextUrl.protocol === "https:",
        },
      );
    } catch {
      return html(
        statusPage(
          "Password could not be saved",
          "This link needs a server secret before a password can stick.",
        ),
        500,
      );
    }
    return response;
  }
  if (form.get("opt_in") === "1") return completeOptIn(request, link, cleaned, form);
  return renderVisit(request, cleaned);
}
