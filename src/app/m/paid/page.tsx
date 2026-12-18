import type { Metadata } from "next";
import { validCallbackSignature } from "@/lib/payments/razorpay";
import { waConfig } from "@/lib/whatsapp/config";
import { markOrderPaid } from "@/lib/whatsapp/orders";
import styles from "../m.module.css";

export const metadata: Metadata = { title: "Payment", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Where Razorpay sends the customer after a payment link. A valid signature
 * lets us record the payment right away; the webhook does the same, so either is enough.
 */
export default async function PaidPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { displayNumber } = waConfig();
  const wa = displayNumber ? `https://wa.me/${displayNumber}` : null;

  const p = {
    linkId: sp.razorpay_payment_link_id ?? "",
    reference: sp.razorpay_payment_link_reference_id ?? "",
    status: sp.razorpay_payment_link_status ?? "",
    paymentId: sp.razorpay_payment_id ?? "",
    signature: sp.razorpay_signature ?? "",
  };
  let number: string | null = null;
  let paid = false;
  if (p.status === "paid" && p.linkId && validCallbackSignature(p)) {
    const r = await markOrderPaid(p.linkId, { paymentId: p.paymentId }).catch(() => null);
    if (r?.ok) {
      paid = true;
      number = r.order.number;
    }
  }

  return (
    <main className={styles.center}>
      <div className={styles.tick} aria-hidden>
        {paid ? "✓" : "…"}
      </div>
      <h1 className={styles.centerTitle}>{paid ? `Paid! Order ${number} received` : "Checking your payment"}</h1>
      <p className={styles.muted}>
        {paid
          ? "Thank you. The restaurant will confirm your order shortly, and we'll message you on WhatsApp as soon as they do."
          : "If you completed the payment, you'll get a confirmation on WhatsApp in a minute. If not, the order stays unpaid and nothing is charged."}
      </p>
      {wa && (
        <a href={wa} className={styles.primaryBtn}>
          Back to WhatsApp
        </a>
      )}
    </main>
  );
}
