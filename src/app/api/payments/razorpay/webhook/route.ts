import { NextResponse } from "next/server";
import { validWebhookSignature } from "@/lib/payments/razorpay";
import { markOrderPaid, markPaymentLinkClosed } from "@/lib/whatsapp/orders";

/**
 * Razorpay webhook (Dashboard → Settings → Webhooks):
 *   URL    https://<site>/api/payments/razorpay/webhook
 *   Secret RAZORPAY_WEBHOOK_SECRET
 *   Events payment_link.paid, payment_link.expired, payment_link.cancelled
 * The signature is checked on the raw body. Handling is idempotent, because
 * Razorpay retries until it gets a 2xx.
 */

interface Payload {
  event?: string;
  payload?: {
    payment_link?: { entity?: { id?: string; status?: string } };
    payment?: { entity?: { id?: string; amount?: number; status?: string } };
  };
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 500_000) return new NextResponse(null, { status: 413 });
  if (!validWebhookSignature(raw, req.headers.get("x-razorpay-signature"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }
  let body: Payload;
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const linkId = body.payload?.payment_link?.entity?.id;
  if (!linkId) return NextResponse.json({ ignored: true });

  try {
    switch (body.event) {
      case "payment_link.paid": {
        const p = body.payload?.payment?.entity;
        const r = await markOrderPaid(linkId, { paymentId: p?.id, amountPaise: p?.amount });
        if (!r.ok && r.reason === "amount mismatch") return NextResponse.json({ error: r.reason }, { status: 200 });
        break;
      }
      case "payment_link.expired":
        await markPaymentLinkClosed(linkId, "expired");
        break;
      case "payment_link.cancelled":
        await markPaymentLinkClosed(linkId, "cancelled");
        break;
    }
  } catch (e) {
    console.error("[payments] webhook handling failed:", e);
    return NextResponse.json({ error: "Temporary failure" }, { status: 500 }); // Razorpay retries
  }
  return NextResponse.json({ ok: true });
}
