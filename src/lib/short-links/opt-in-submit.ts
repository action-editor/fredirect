import { after, NextResponse } from "@/compat/next-server";
import { signState } from "@/lib/auth/signing";
import { utmFromSearch } from "@/lib/short-links/attribution";
import { audienceFields, deliverOptIn } from "@/lib/short-links/audience";
import { optInFormPage, optInFromRow, sparkloopPageScript } from "@/lib/short-links/opt-in";
import { pageThemeFromRow } from "@/lib/short-links/page-theme";
import { classifyDevice } from "@/lib/short-links/rules";
import { type PublicLink, recordSubscriber } from "@/lib/short-links/store";
import { clientIp, deliverWebhooks } from "@/lib/short-links/webhooks";
import { getServiceSupabase } from "@/lib/supabase/service";

const hits = new Map<string, { count: number; reset: number }>();

function allowed(key: string): boolean {
  const now = Date.now();
  const row = hits.get(key);
  if (!row || row.reset < now) {
    hits.set(key, { count: 1, reset: now + 10 * 60 * 1000 });
    return true;
  }
  row.count += 1;
  return row.count <= 20;
}

function text(form: FormData, name: string, max: number): string {
  const value = form.get(name);
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

export async function completeOptIn(
  request: Request,
  link: PublicLink,
  slug: string,
  form: FormData,
): Promise<NextResponse> {
  const optIn = optInFromRow(link.row);
  const action = `${slug ? `/${slug}` : "/"}${new URL(request.url).search}`;
  const labels: Record<string, string> = {};
  if (optIn.provider && optIn.targetId) {
    const fields = await audienceFields(
      getServiceSupabase(),
      link.row.owner_user_id,
      optIn.provider,
      optIn.targetId,
    );
    for (const field of fields) labels[field.id] = field.label;
  }
  const page = (error?: string) =>
    html(
      optInFormPage({
        action,
        fields: optIn.fields,
        customLabels: labels,
        script: optIn.sparkloopId ? sparkloopPageScript(optIn.sparkloopId) : null,
        holdOffer: Boolean(optIn.sparkloopId || optIn.sparkloopUrl),
        error,
        theme: pageThemeFromRow(link.row.page_theme),
      }),
      error ? 400 : 200,
    );
  if (optIn.mode !== "form" || !optIn.provider || !optIn.targetId)
    return page("This link is not collecting an opt-in");
  const ip =
    (request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for"))
      ?.split(",")[0]
      ?.trim() ?? "";
  if (!allowed(`${link.row.id}|${ip}`)) return page("Too many tries. Wait a few minutes.");
  const email = text(form, "email", 200);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return page("Enter a valid email address");
  const firstName = optIn.fields.includes("first_name")
    ? text(form, "first_name", 80) || null
    : null;
  const lastName = optIn.fields.includes("last_name") ? text(form, "last_name", 80) || null : null;
  const phone = optIn.fields.includes("phone") ? text(form, "phone", 40) || null : null;
  const custom = optIn.fields
    .filter((field) => field.startsWith("cf:"))
    .map((field) => ({ id: field, value: text(form, field, 200) }));
  const utm = utmFromSearch(new URL(request.url).searchParams);
  const sent = await deliverOptIn(
    link.row.owner_user_id,
    optIn,
    {
      email,
      firstName,
      lastName,
      phone,
      custom,
    },
    link.row.id,
    utm,
  );
  if (!sent.ok) return page(sent.error);
  await recordSubscriber(getServiceSupabase(), link.row.id, optIn.provider, email);
  const fields: Record<string, string> = { email, ...utm };
  if (firstName) fields.first_name = firstName;
  if (lastName) fields.last_name = lastName;
  if (phone) fields.phone = phone;
  for (const row of custom) if (row.value) fields[row.id] = row.value;
  after(() =>
    deliverWebhooks(link.webhooks, {
      event: "subscription",
      linkId: link.row.id,
      cid: null,
      device: classifyDevice(request.headers.get("user-agent") ?? ""),
      country: request.headers.get("cf-ipcountry"),
      ip: clientIp(
        request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for"),
      ),
      referrer: null,
      source: null,
      destination: link.row.destination_url,
      clickedAt: new Date().toISOString(),
      userAgent: request.headers.get("user-agent"),
      amount: null,
      currency: null,
      txid: null,
      fields,
    }),
  );
  const response = NextResponse.redirect(new URL(action, request.url), 303);
  response.cookies.set(`ec_slo_${link.row.id}`, signState({ linkId: link.row.id }), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
    secure: new URL(request.url).protocol === "https:",
  });
  if (optIn.sparkloopId || optIn.sparkloopUrl) {
    response.cookies.set(`ec_sls_${link.row.id}`, signState({ linkId: link.row.id, email }), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 10,
      secure: new URL(request.url).protocol === "https:",
    });
  }
  return response;
}

function html(body: string, status = 200): NextResponse {
  return new NextResponse(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}
