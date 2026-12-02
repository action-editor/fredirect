/**
 * `next/headers` on TanStack Start, for the length of the move off Next.js.
 * Server only: it reads the request Start is
 * answering, so it works wherever Next's did (a server function, a server
 * route, anything they call).
 */
import { getRequestHeaders, setCookie as setResponseCookie } from "@tanstack/react-start/server";
import {
  type CookieOptions,
  cookieFromArgs,
  parseCookieHeader,
  type RequestCookie,
  type ResponseCookie,
} from "./next-server";

export async function headers(): Promise<Headers> {
  return getRequestHeaders() as unknown as Headers;
}

export async function cookies() {
  const requestHeaders = getRequestHeaders() as unknown as Headers;
  const map = parseCookieHeader(requestHeaders.get("cookie"));
  const store = {
    get(name: string): RequestCookie | undefined {
      const value = map.get(name);
      return value === undefined ? undefined : { name, value };
    },
    getAll(): RequestCookie[] {
      return [...map].map(([name, value]) => ({ name, value }));
    },
    has(name: string): boolean {
      return map.has(name);
    },
    set(...args: [string, string, CookieOptions?] | [ResponseCookie]) {
      const { name, value, ...options } = cookieFromArgs(args);
      map.set(name, value);
      setResponseCookie(name, value, {
        path: "/",
        ...options,
        expires: options.expires === undefined ? undefined : new Date(options.expires),
      } as Parameters<typeof setResponseCookie>[2]);
      return store;
    },
    delete(name: string) {
      map.delete(name);
      setResponseCookie(name, "", { path: "/", expires: new Date(0) });
      return store;
    },
  };
  return store;
}

/** Next's preview mode. This app never turns it on. */
export async function draftMode() {
  return { isEnabled: false, enable() {}, disable() {} };
}
