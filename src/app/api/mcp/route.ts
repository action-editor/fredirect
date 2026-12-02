import type { NextRequest } from "@/compat/next-server";
import { LINK_ZONE } from "@/site.config";
import { getUserForApiKey } from "@/lib/mcp/api-key";
import { linkTools, McpToolError } from "@/lib/mcp/tools";
import { getServiceSupabase } from "@/lib/supabase/service";

/**
 * The f(Redirect) MCP server: Streamable HTTP, stateless, JSON responses.
 * Authenticated by the account's API token, as `Authorization: Bearer ec_…`
 * or `?key=ec_…` (for clients that only take a URL). Connector address:
 * <SITE_ORIGIN>/api/mcp?key=<token>.
 */

export const dynamic = "force-dynamic";

const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

const INSTRUCTIONS = `f(Redirect) short links. Call link_domains for a domainId (a free name such as yourname.${LINK_ZONE} can be added with link_add_domain), then link_create. link_stats reads clicks and sales; link_qr gives the QR code.`;

type RpcRequest = {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers":
    "Authorization, Content-Type, Mcp-Session-Id, Mcp-Protocol-Version",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

function rpcError(id: RpcRequest["id"], code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

async function handle(message: RpcRequest, userId: string): Promise<unknown | null> {
  const { id, method, params = {} } = message;
  // Notifications (no id) get no reply.
  if (id === undefined || id === null) return null;
  switch (method) {
    case "initialize": {
      const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "fredirect", title: "f(Redirect)", version: "1.0.0" },
          instructions: INSTRUCTIONS,
        },
      };
    }
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: linkTools.map((tool) => ({
            name: tool.name,
            description: tool.description,
            inputSchema: tool.inputSchema,
          })),
        },
      };
    case "resources/list":
      return { jsonrpc: "2.0", id, result: { resources: [] } };
    case "prompts/list":
      return { jsonrpc: "2.0", id, result: { prompts: [] } };
    case "tools/call": {
      const name = typeof params.name === "string" ? params.name : "";
      const tool = linkTools.find((row) => row.name === name);
      if (!tool) return rpcError(id, -32602, `Unknown tool: ${name}`);
      const args =
        params.arguments && typeof params.arguments === "object"
          ? (params.arguments as Record<string, unknown>)
          : {};
      try {
        const result = await tool.handler(args, { userId, supabase: getServiceSupabase() });
        const structured =
          result && typeof result === "object" && !Array.isArray(result) ? result : { result };
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(structured) }],
            structuredContent: structured,
          },
        };
      } catch (err) {
        const text =
          err instanceof McpToolError
            ? err.message
            : err instanceof Error
              ? err.message
              : "The tool failed";
        if (!(err instanceof McpToolError)) console.error(`[mcp] ${name}`, err);
        return {
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text }], isError: true },
        };
      }
    }
    default:
      return rpcError(id, -32601, `Method not found: ${method ?? ""}`);
  }
}

export async function POST(request: NextRequest) {
  const user = await getUserForApiKey(request);
  if (!user) {
    return new Response(
      JSON.stringify(
        rpcError(
          null,
          -32001,
          "Add your f(Redirect) API token: ?key=ec_… or Authorization: Bearer ec_…",
        ),
      ),
      { status: 401, headers: { "Content-Type": "application/json", ...CORS } },
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(rpcError(null, -32700, "Parse error"), 400);
  }
  if (Array.isArray(body)) {
    const replies = (
      await Promise.all(body.map((row) => handle(row as RpcRequest, user.userId)))
    ).filter((row) => row !== null);
    return replies.length ? json(replies) : new Response(null, { status: 202, headers: CORS });
  }
  const reply = await handle(body as RpcRequest, user.userId);
  return reply === null ? new Response(null, { status: 202, headers: CORS }) : json(reply);
}

/** No server-to-client stream: this server only answers requests. */
export async function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST, OPTIONS", ...CORS } });
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
