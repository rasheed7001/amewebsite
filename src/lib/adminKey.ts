import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { isAdmin } from "./admin";

/**
 * Allows an admin API call when it carries the `x-admin-key` header matching
 * ADMIN_KEY (for scripts/cron), or comes from a signed-in admin's browser.
 * With ADMIN_KEY unset, only signed-in admins get in.
 */
export async function adminApiAllowed(req: Request) {
  const key = process.env.ADMIN_KEY ?? "";
  const given = req.headers.get("x-admin-key") ?? "";
  if (key.length >= 24 && given) {
    const h = (s: string) => createHash("sha256").update(s).digest();
    if (timingSafeEqual(h(given), h(key))) return true;
  }
  return isAdmin();
}
