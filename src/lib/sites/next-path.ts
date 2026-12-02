/** Only same-origin relative paths. Blocks protocol-relative and absolute URLs. */
export function safeNextPath(next: string | null | undefined, fallback = "/app"): string {
  if (!next) return fallback;
  if (!next.startsWith("/")) return fallback;
  if (next.startsWith("//")) return fallback;
  if (next.includes("://") || next.includes("\\")) return fallback;
  return next;
}
