import "server-only";
import { GST_RATE } from "../order";
import { createPaymentLink, razorpayEnabled } from "../payments/razorpay";
import { createOrder, getOrderByPaymentLink, updateOrder, type OrderSource, type StoredOrder } from "../repo";
import { waConfig } from "./config";
import * as wa from "./graph";
import { getCustomer, logMessage, saveCustomer, type Customer, type StateData } from "./store";

/**
 * Placing and paying for orders from WhatsApp, shared by the chat bot
 * (source "whatsapp") and the mini shop (source "web_whatsapp").
 * Prices, availability and stock are always re-checked in the database.
 *
 *  Every order starts as "pending" and the customer is told it was received.
 *  The restaurant confirms it in Admin → Orders (stock is reduced then), and
 *  the customer gets the confirmation message (sendConfirmation).
 *
 *  COD    → pending → "order received" message.
 *  Online → pending → Razorpay payment link sent on WhatsApp → webhook (or the
 *           customer's redirect) marks it paid, still pending → "order received,
 *           paid" message. Expired/cancelled links cancel the unpaid order.
 */

export type Payment = "cod" | "online";

export const paymentOptions = () => ({ cod: waConfig().enableCod, online: razorpayEnabled() });

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function orderBill(o: StoredOrder) {
  const rows = o.items.map((i) => `${i.qty} × ${i.name}  ${rupees(i.line_total)}`);
  rows.push("", `Subtotal  ${rupees(o.subtotal)}`, `GST (5%)  ${rupees(o.tax)}`);
  if (o.deliveryCharge) rows.push(`Delivery  ${rupees(o.deliveryCharge)}`);
  rows.push(`*Total  ${rupees(o.total)}*`);
  return rows.join("\n");
}

async function out(customer: Customer, type: string, body: string, p: Promise<wa.SendResult>) {
  const r = await p;
  await logMessage(customer.id, "out", type, r.ok ? body : `[not sent: ${r.error}] ${body}`, r.messageId);
  return r;
}

export type PlaceResult =
  | { ok: true; order: StoredOrder; payUrl?: string }
  | { ok: false; reason: "changed"; skipped: { dish_id: string; name: string; reason: string }[] }
  | { ok: false; reason: "payment_unavailable" | "payment_failed"; message: string };

export async function placeCustomerOrder(input: {
  customer: Customer;
  source: Extract<OrderSource, "whatsapp" | "web_whatsapp">;
  items: { dish_id: string; qty: number }[];
  address: string;
  location?: StateData["location"];
  note?: string;
  payment: Payment;
}): Promise<PlaceResult> {
  const cfg = waConfig();
  const opts = paymentOptions();
  if (!opts[input.payment]) {
    return { ok: false, reason: "payment_unavailable", message: input.payment === "cod" ? "Cash on delivery is off right now." : "Online payment isn't available right now." };
  }
  const c = input.customer;

  const { order, skipped } = await createOrder({
    source: input.source,
    name: c.name || "WhatsApp customer",
    phone: `+${c.waId}`,
    mode: "delivery",
    payment: input.payment,
    address: input.address,
    details: { location: input.location ?? null, ...(input.note ? { note: input.note } : {}) },
    customerId: c.id,
    phoneNumberId: c.phoneNumberId,
    deliveryCharge: cfg.deliveryCharge,
    taxRate: GST_RATE,
    items: input.items,
  });
  if (!order || skipped.length) {
    if (order) await updateOrder(order.id, { status: "cancelled" }); // partial: never charge a different total
    return { ok: false, reason: "changed", skipped };
  }

  // The cart is done with either way; remember the address for next time.
  await saveCustomer(c.id, { state: "idle", data: { cart: {} }, savedAddress: input.address, savedLocation: input.location ?? c.savedLocation });

  if (input.payment === "cod") {
    await sendReceived(c, order);
    return { ok: true, order };
  }

  // Online: payment link, sent on WhatsApp too.
  let link;
  try {
    link = await createPaymentLink({
      amountRupees: order.total,
      currency: cfg.currency,
      reference: order.number,
      description: `${cfg.businessName} order ${order.number}`,
      customerName: c.name || "Customer",
      customerPhone: `+${c.waId}`,
      callbackUrl: `${cfg.siteUrl}/m/paid`,
      orderId: order.id,
    });
  } catch (e) {
    console.error("[payments] creating payment link failed:", e instanceof Error ? e.message : e);
    await updateOrder(order.id, { status: "cancelled", payment_status: "failed" });
    return { ok: false, reason: "payment_failed", message: "We couldn't start the online payment. Please try again or choose cash on delivery." };
  }
  const pending = (await updateOrder(order.id, { payment_link_id: link.id, payment_link_url: link.shortUrl, payment_status: "pending" })) ?? order;
  await out(
    c,
    "payment_link",
    `[pay link] ${pending.number} ${rupees(pending.total)}`,
    wa.sendCtaUrl(
      c.waId,
      `🧾 *Order ${pending.number}*\n\n${orderBill(pending)}\n\n📍 ${pending.address}\n\nTap *Pay now* to pay ${rupees(pending.total)} securely with Razorpay (UPI, cards, netbanking). The link is valid for 30 minutes.`,
      "Pay now",
      link.shortUrl,
    ),
  );
  return { ok: true, order: pending, payUrl: link.shortUrl };
}

/** Sent when the order is placed (or paid online): waiting for the restaurant. */
export async function sendReceived(c: Customer, o: StoredOrder) {
  const paid = o.paymentStatus === "paid";
  const text = [
    `🧾 *Order ${o.number} received!*`,
    "",
    orderBill(o),
    "",
    `📍 ${o.address}`,
    paid ? `💳 Paid online: ${rupees(o.total)}. Thank you!` : `💵 Cash on delivery: ${rupees(o.total)}`,
    "",
    "⏳ Waiting for the restaurant to confirm. We'll message you here as soon as it's confirmed.",
  ].join("\n");
  await out(
    c,
    "buttons",
    text,
    wa.sendButtons(c.waId, text, [
      { id: "orders", title: "Track order" },
      { id: "menu", title: "Order more" },
    ]),
  );
}

/** Sent when the restaurant confirms the order in the admin. */
export async function sendConfirmation(c: Customer, o: StoredOrder) {
  const paid = o.paymentStatus === "paid";
  const text = [
    `✅ *Order ${o.number} confirmed!*`,
    "",
    orderBill(o),
    "",
    `📍 ${o.address}`,
    paid ? `💳 Paid online: ${rupees(o.total)}. Thank you!` : `💵 Please keep ${rupees(o.total)} ready in cash.`,
    "",
    "We're cooking it now and will message you when it's on the way. 🛵",
  ].join("\n");
  await out(
    c,
    "buttons",
    text,
    wa.sendButtons(c.waId, text, [
      { id: "orders", title: "Track order" },
      { id: "menu", title: "Order more" },
    ]),
  );
}

/** Razorpay says the link was paid (webhook or verified redirect). Safe to call twice. */
export async function markOrderPaid(linkId: string, info: { paymentId?: string; amountPaise?: number } = {}) {
  const order = await getOrderByPaymentLink(linkId);
  if (!order) return { ok: false as const, reason: "unknown link" };
  if (order.paymentStatus === "paid") return { ok: true as const, order, already: true };
  if (info.amountPaise !== undefined && info.amountPaise !== Math.round(order.total * 100)) {
    console.error(`[payments] amount mismatch on ${order.number}: got ${info.amountPaise}, expected ${order.total * 100}`);
    return { ok: false as const, reason: "amount mismatch" };
  }
  if (order.status === "cancelled") {
    // Paid after we gave up on it (e.g. link expired): needs a person.
    await updateOrder(order.id, { payment_status: "paid", details: { ...order.details, razorpay_payment_id: info.paymentId ?? null, paid_after_cancel: true } });
    console.error(`[payments] ${order.number} was paid after being cancelled; refund or restore it manually.`);
    return { ok: true as const, order, already: false };
  }
  // Paid, but it still waits for the restaurant to confirm it.
  const paid = (await updateOrder(order.id, { payment_status: "paid", details: { ...order.details, razorpay_payment_id: info.paymentId ?? null } })) ?? order;
  if (paid.customerId) {
    const c = await getCustomer(paid.customerId);
    if (c) await sendReceived(c, paid);
  }
  return { ok: true as const, order: paid, already: false };
}

/** Link expired or was cancelled before payment: cancel the pending order and tell the customer. */
export async function markPaymentLinkClosed(linkId: string, status: "expired" | "cancelled") {
  const order = await getOrderByPaymentLink(linkId);
  if (!order || order.paymentStatus === "paid" || order.status !== "pending") return;
  await updateOrder(order.id, { status: "cancelled", payment_status: "failed" });
  if (order.customerId) {
    const c = await getCustomer(order.customerId);
    if (c) {
      const text = `⌛ The payment link for order *${order.number}* ${status === "expired" ? "expired" : "was cancelled"}, so the order was cancelled. Nothing was charged.\n\nReply *menu* to order again.`;
      await out(c, "text", text, wa.sendText(c.waId, text));
    }
  }
}
