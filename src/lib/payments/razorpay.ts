import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Razorpay Payment Links over the REST API with built-in fetch (no SDK).
 * Keys come only from env: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET,
 * RAZORPAY_WEBHOOK_SECRET. RAZORPAY_API_BASE exists only so tests can use a mock.
 */

export function razorpayConfig() {
  return {
    keyId: process.env.RAZORPAY_KEY_ID ?? "",
    keySecret: process.env.RAZORPAY_KEY_SECRET ?? "",
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? "",
    apiBase: (process.env.RAZORPAY_API_BASE || "https://api.razorpay.com").replace(/\/$/, ""),
  };
}

/** Online payment is offered only when all three Razorpay settings are present. */
export const razorpayEnabled = () => {
  const c = razorpayConfig();
  return Boolean(c.keyId && c.keySecret && c.webhookSecret);
};

export interface PaymentLink {
  id: string;
  shortUrl: string;
}

export async function createPaymentLink(input: {
  amountRupees: number;
  currency: string;
  reference: string; // our order number
  description: string;
  customerName: string;
  customerPhone: string; // +91…
  callbackUrl: string;
  orderId: number;
  expiresInMinutes?: number;
}): Promise<PaymentLink> {
  const c = razorpayConfig();
  const res = await fetch(`${c.apiBase}/v1/payment_links`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${c.keyId}:${c.keySecret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: Math.round(input.amountRupees * 100), // paise
      currency: input.currency,
      accept_partial: false,
      reference_id: input.reference,
      description: input.description.slice(0, 2048),
      customer: { name: input.customerName.slice(0, 100), contact: input.customerPhone },
      notify: { sms: false, email: false }, // we send the link on WhatsApp ourselves
      reminder_enable: false,
      callback_url: input.callbackUrl,
      callback_method: "get",
      // Razorpay needs at least 15 minutes.
      expire_by: Math.floor(Date.now() / 1000) + 60 * Math.max(16, input.expiresInMinutes ?? 30),
      notes: { order_id: String(input.orderId), order_number: input.reference },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as { id?: string; short_url?: string; error?: { description?: string } };
  if (!res.ok || !data.id || !data.short_url) {
    // Never log the keys; the error description is safe.
    throw new Error(`Razorpay: ${data.error?.description ?? `HTTP ${res.status}`}`);
  }
  return { id: data.id, shortUrl: data.short_url };
}

const hmacHex = (secret: string, body: string) => createHmac("sha256", secret).update(body, "utf8").digest("hex");
function sameHex(a: string, b: string) {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
}

/** X-Razorpay-Signature on webhooks: HMAC-SHA256 of the raw body with the webhook secret. */
export function validWebhookSignature(rawBody: string, signature: string | null) {
  const { webhookSecret } = razorpayConfig();
  if (!webhookSecret || !signature || !/^[0-9a-f]+$/i.test(signature)) return false;
  return sameHex(hmacHex(webhookSecret, rawBody), signature);
}

/**
 * Signature on the customer's redirect back from a payment link:
 * HMAC-SHA256("linkId|referenceId|status|paymentId") with the key secret.
 */
export function validCallbackSignature(p: { linkId: string; reference: string; status: string; paymentId: string; signature: string }) {
  const { keySecret } = razorpayConfig();
  if (!keySecret || !/^[0-9a-f]+$/i.test(p.signature)) return false;
  return sameHex(hmacHex(keySecret, `${p.linkId}|${p.reference}|${p.status}|${p.paymentId}`), p.signature);
}
