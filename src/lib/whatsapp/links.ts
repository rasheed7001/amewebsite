import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { BUSINESS_ID, sb } from "../supabase";
import { getCustomer, type Customer } from "./store";

/**
 * One-time links to the mini shop (/m/<token>), sent to a WhatsApp customer.
 * Valid for 2 hours and for one order. Only a SHA-256 hash of the token is
 * stored, so a database leak can't be used to open someone's shop link.
 */

export const LINK_HOURS = 2;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function issueLink(customerId: number): Promise<string> {
  const token = randomBytes(18).toString("base64url"); // 24 chars, 144 bits
  const { error } = await sb()
    .from("wa_links")
    .insert({
      token_hash: hash(token),
      business_id: BUSINESS_ID(),
      customer_id: customerId,
      expires_at: new Date(Date.now() + LINK_HOURS * 3600_000).toISOString(),
    });
  if (error) throw new Error(`Creating shop link: ${error.message}`);
  // Housekeeping: drop links that expired over a day ago.
  void sb()
    .from("wa_links")
    .delete()
    .lt("expires_at", new Date(Date.now() - 24 * 3600_000).toISOString())
    .then(() => {});
  return token;
}

export type LinkCheck =
  | { ok: true; customer: Customer; tokenHash: string; expiresAt: string }
  | { ok: false; reason: "invalid" | "expired" | "used" };

export async function resolveLink(token: string): Promise<LinkCheck> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return { ok: false, reason: "invalid" };
  const tokenHash = hash(token);
  const { data, error } = await sb()
    .from("wa_links")
    .select("customer_id, expires_at, used_at")
    .eq("token_hash", tokenHash)
    .eq("business_id", BUSINESS_ID())
    .maybeSingle();
  if (error || !data) return { ok: false, reason: "invalid" };
  if (data.used_at) return { ok: false, reason: "used" };
  if (new Date(data.expires_at as string).getTime() <= Date.now()) return { ok: false, reason: "expired" };
  const customer = await getCustomer(Number(data.customer_id));
  if (!customer) return { ok: false, reason: "invalid" };
  return { ok: true, customer, tokenHash, expiresAt: data.expires_at as string };
}

/** Marks the link used; false if it was already used (double submit). */
export async function claimLink(tokenHash: string): Promise<boolean> {
  const { data, error } = await sb()
    .from("wa_links")
    .update({ used_at: new Date().toISOString() })
    .eq("token_hash", tokenHash)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("token_hash");
  if (error) throw new Error(`Using shop link: ${error.message}`);
  return (data ?? []).length === 1;
}

/** Undo a claim when the order couldn't be placed, so the customer can retry. */
export async function releaseLink(tokenHash: string) {
  await sb().from("wa_links").update({ used_at: null }).eq("token_hash", tokenHash);
}

export async function attachOrder(tokenHash: string, orderId: number) {
  await sb().from("wa_links").update({ order_id: orderId }).eq("token_hash", tokenHash);
}
