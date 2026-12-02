import { NextResponse } from "@/compat/next-server";
import QRCode from "qrcode";
import { qrTarget } from "@/lib/short-links/qr";
import { getServiceSupabase } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse(null, { status: 404 });
  const supabase = getServiceSupabase();
  const { data } = await supabase
    .from("short_links")
    .select("slug, domain_id")
    .eq("id", id)
    .maybeSingle();
  if (!data) return new NextResponse(null, { status: 404 });
  const domain = await supabase
    .from("link_domains")
    .select("hostname")
    .eq("id", String(data.domain_id))
    .maybeSingle();
  const hostname = domain.data?.hostname;
  if (!hostname) return new NextResponse(null, { status: 404 });
  const slug = String(data.slug ?? "");
  const publicUrl = slug ? `https://${hostname}/${slug}` : `https://${hostname}`;
  const png = await QRCode.toBuffer(qrTarget(publicUrl), {
    type: "png",
    width: 512,
    margin: 1,
  });
  return new NextResponse(new Uint8Array(png), {
    headers: {
      "content-type": "image/png",
      "cache-control": "public, max-age=86400",
      "access-control-allow-origin": "*",
    },
  });
}
