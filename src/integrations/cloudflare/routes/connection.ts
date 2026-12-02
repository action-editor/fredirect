/** GET / DELETE /api/v1/cloudflare: the person's Cloudflare connections, and disconnecting one. */
import { cookies } from "@/compat/next-headers";
import { cloudflareConfigured } from "../oauth";
import { cloudflareStatus, disconnectCloudflare } from "../store";
import { readSessionCookie, SESSION_COOKIE } from "@/lib/auth/signing";
import { claimVisibleZones } from "@/lib/short-links/domain-access";
import { shortLinkSession } from "@/lib/short-links/product-access";

async function userId(): Promise<string | null> {
  const jar = await cookies();
  const id = readSessionCookie(jar.get(SESSION_COOKIE)?.value);
  if (!id) return null;
  const session = await shortLinkSession(id);
  if (!session.allowed) return null;
  return id;
}

export async function GET() {
  const id = await userId();
  if (!id) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const status = await cloudflareStatus(id);
  if (status.connected) {
    try {
      await claimVisibleZones(id);
    } catch (err) {
      console.error("[cloudflare] claim zones", err);
    }
  }
  return Response.json({ configured: cloudflareConfigured(), ...status });
}

export async function DELETE(request: Request) {
  const id = await userId();
  if (!id) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const connectionId = new URL(request.url).searchParams.get("connectionId")?.trim();
  if (!connectionId) return Response.json({ error: "connectionId is required" }, { status: 400 });
  await disconnectCloudflare(id, connectionId);
  return Response.json({ connected: false });
}
