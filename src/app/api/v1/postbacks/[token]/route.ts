import type { NextRequest } from "@/compat/next-server";
import { after } from "@/compat/next-server";
import { recordConversion } from "@/lib/short-links/store";
import { deliverWebhooks } from "@/lib/short-links/webhooks";
import { getServiceSupabase } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

function readFields(url: URL, body: Record<string, unknown> | null) {
  const pick = (key: string): string => {
    const fromQuery = url.searchParams.get(key);
    if (fromQuery) return fromQuery;
    const fromBody = body?.[key];
    return typeof fromBody === "string" ? fromBody : "";
  };
  const amountRaw = pick("amount");
  const amount = amountRaw ? Number(amountRaw) : null;
  return {
    cid: pick("cid") || null,
    amount: amount != null && Number.isFinite(amount) ? amount : null,
    currency: pick("currency") || null,
    txid: pick("txid") || null,
  };
}

async function handle(request: NextRequest, token: string) {
  let body: Record<string, unknown> | null = null;
  if (request.method === "POST") {
    const text = await request.text();
    if (text) {
      try {
        body = JSON.parse(text) as Record<string, unknown>;
      } catch {
        body = Object.fromEntries(new URLSearchParams(text));
      }
    }
  }
  const fields = readFields(request.nextUrl, body);
  const result = await recordConversion({ token, ...fields });
  if (!result.ok)
    return Response.json(
      { error: result.status === 429 ? "Too many postbacks" : "Not found" },
      { status: result.status },
    );
  if (!result.duplicate)
    after(() => fanoutConversion(token, fields.cid, fields.amount, fields.currency, fields.txid));
  return Response.json({ ok: true, duplicate: result.duplicate });
}

async function fanoutConversion(
  token: string,
  cid: string | null,
  amount: number | null,
  currency: string | null,
  txid: string | null,
) {
  const supabase = getServiceSupabase();
  const { data: link } = await supabase
    .from("short_links")
    .select("id")
    .eq("postback_token", token)
    .maybeSingle();
  if (!link) return;
  const linkId = String((link as { id: string }).id);
  const { data: hooks } = await supabase
    .from("short_link_webhooks")
    .select("event, device, url")
    .eq("short_link_id", linkId)
    .eq("event", "conversion");
  if (!hooks?.length) return;
  let device: string | null = null;
  let country: string | null = null;
  let referrer: string | null = null;
  if (cid) {
    const { data: click } = await supabase
      .from("short_link_clicks")
      .select("device, country, referrer_host")
      .eq("cid", cid)
      .eq("short_link_id", linkId)
      .maybeSingle();
    if (click) {
      device = (click as { device: string | null }).device;
      country = (click as { country: string | null }).country;
      referrer = (click as { referrer_host: string | null }).referrer_host;
    }
  }
  await deliverWebhooks(
    hooks.map((hook) => ({
      event: "conversion" as const,
      device: (hook as { device: null }).device,
      url: String((hook as { url: string }).url),
    })),
    {
      event: "conversion",
      linkId,
      cid,
      device,
      country,
      ip: null,
      referrer,
      source: null,
      destination: null,
      clickedAt: new Date().toISOString(),
      userAgent: null,
      amount,
      currency,
      txid,
      fields: null,
    },
  );
}

export async function GET(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  return handle(request, token);
}

export async function POST(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  return handle(request, token);
}
