export type ExpireUnit = "hours" | "days" | "weeks" | "months";

/** Absolute expiry counted from `now`. Months follow the calendar. */
export function expiresAtFromSpan(now: number, amount: number, unit: ExpireUnit): string | null {
  if (!Number.isInteger(amount) || amount < 1 || amount > 999) return null;
  const date = new Date(now);
  if (unit === "hours") date.setTime(now + amount * 60 * 60 * 1000);
  else if (unit === "days") date.setTime(now + amount * 24 * 60 * 60 * 1000);
  else if (unit === "weeks") date.setTime(now + amount * 7 * 24 * 60 * 60 * 1000);
  else if (unit === "months") {
    // UTC, and clamp to the last day so Jan 31 + 1 month is Feb 28/29.
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + amount);
    const lastDay = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
    ).getUTCDate();
    date.setUTCDate(Math.min(day, lastDay));
  } else return null;
  return date.toISOString();
}
