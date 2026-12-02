/**
 * Runs a Next.js route handler file (`export async function GET(request,
 * { params })`) as a TanStack Start server route, for the length of the move
 * off Next.js. The files under src/routes that
 * call this are written by scripts/tanstack/generate-server-routes.mjs.
 */
import { NextRequest } from "./next-server";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
type NextHandler = (
  request: NextRequest,
  ctx: { params: Promise<Record<string, unknown>> },
) => Response | Promise<Response>;
type RouteModule = Partial<Record<Method, NextHandler>>;
/** A handler file as written for Next.js: its types are Next's own, which this file stands in for. */
type AnyRouteModule = Record<string, unknown>;
type StartHandler = (ctx: {
  request: Request;
  params: Record<string, string | undefined>;
}) => Promise<Response>;

type Options = {
  /** The name Next gave a catch-all segment (`[...slug]`): its parts, as an array. */
  splat?: string;
};

export function nextRoute(
  load: () => Promise<AnyRouteModule>,
  methods: readonly Method[],
  options: Options = {},
): Record<string, StartHandler> {
  const run =
    (method: Method): StartHandler =>
    async ({ request, params }) => {
      const mod = (await load()) as RouteModule;
      const handler = mod[method];
      if (!handler) return new Response(null, { status: 405 });
      return handler(new NextRequest(request), {
        params: Promise.resolve(nextParams(params, options)),
      });
    };

  const handlers: Record<string, StartHandler> = {};
  for (const method of methods) handlers[method] = run(method);

  // Next answers HEAD from GET when a route has no HEAD of its own.
  if (handlers.GET && !handlers.HEAD) {
    handlers.HEAD = async (ctx) => {
      const response = await run("GET")({
        ...ctx,
        request: new Request(ctx.request.url, { method: "GET", headers: ctx.request.headers }),
      });
      return new Response(null, { status: response.status, headers: response.headers });
    };
  }
  // Next answers OPTIONS itself, and 405 for a method the file does not
  // export. Without these Start would go on to render a page for the address.
  const allow = [...new Set([...Object.keys(handlers), "OPTIONS"])].join(", ");
  if (!handlers.OPTIONS) {
    handlers.OPTIONS = async () => new Response(null, { status: 204, headers: { allow } });
  }
  for (const method of ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]) {
    handlers[method] ??= async () => new Response(null, { status: 405, headers: { allow } });
  }
  return handlers;
}

function nextParams(
  params: Record<string, string | undefined>,
  options: Options,
): Record<string, unknown> {
  const { _splat, ...rest } = params;
  const out: Record<string, unknown> = { ...rest };
  if (options.splat) {
    out[options.splat] = _splat ? _splat.split("/").filter(Boolean) : undefined;
  }
  return out;
}
