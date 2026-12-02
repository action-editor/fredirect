/**
 * Who counts as an app admin: an address in the `ADMIN_EMAILS` list.
 *
 * Pure: the row is passed in.
 */
export function adminEmails(raw: string | undefined = process.env.ADMIN_EMAILS): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAppAdmin(
  user: { email?: string | null } | null | undefined,
  emails: Set<string> = adminEmails(),
): boolean {
  if (!user) return false;
  const email = (user.email ?? "").trim().toLowerCase();
  return email.length > 0 && emails.has(email);
}
