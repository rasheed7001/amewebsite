import { NextResponse } from "next/server";
import { MAX_QTY } from "@/lib/order";
import { attachOrder, claimLink, releaseLink, resolveLink } from "@/lib/whatsapp/links";
import { placeCustomerOrder, type Payment } from "@/lib/whatsapp/orders";

/**
 * Places an order from the mini shop (/m/<token>). Everything the browser
 * sends is re-checked: the link (unexpired, unused), quantities, the address,
 * the payment choice, and — in the database — prices, availability and stock.
 */

const SKU = /^[a-z0-9-]{1,60}$/;

export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const link = await resolveLink(token);
  if (!link.ok) {
    return NextResponse.json({ error: link.reason === "used" ? "This link was already used for an order." : "This link has expired." }, { status: 410 });
  }

  let body: { cart?: Record<string, unknown>; address?: { saved?: boolean; text?: string }; note?: string; payment?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const entries = Object.entries(body.cart ?? {});
  if (!entries.length || entries.length > 60) return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });
  const items: { dish_id: string; qty: number }[] = [];
  for (const [sku, q] of entries) {
    if (!SKU.test(sku) || !Number.isInteger(q) || (q as number) < 1 || (q as number) > MAX_QTY) {
      return NextResponse.json({ error: "Something is wrong with the quantities in your cart." }, { status: 400 });
    }
    items.push({ dish_id: sku, qty: q as number });
  }

  const c = link.customer;
  const useSaved = body.address?.saved === true && !!c.savedAddress;
  const address = useSaved ? c.savedAddress! : String(body.address?.text ?? "").trim();
  if (address.length < 8 || address.length > 300) {
    return NextResponse.json({ error: "Please enter your full delivery address (door / flat no., street, area, landmark)." }, { status: 400 });
  }
  const note = String(body.note ?? "").trim().slice(0, 200);
  const payment = body.payment as Payment;
  if (payment !== "cod" && payment !== "online") return NextResponse.json({ error: "Choose how you'll pay." }, { status: 400 });

  // One order per link: claim it first so a double tap can't order twice.
  if (!(await claimLink(link.tokenHash))) {
    return NextResponse.json({ error: "This link was already used for an order." }, { status: 410 });
  }
  try {
    const r = await placeCustomerOrder({
      customer: c,
      source: "web_whatsapp",
      items,
      address,
      location: useSaved ? c.savedLocation : null,
      note: note || undefined,
      payment,
    });
    if (!r.ok) {
      await releaseLink(link.tokenHash);
      if (r.reason === "changed") {
        return NextResponse.json(
          { error: "Some dishes just changed. Please check your cart.", skipped: r.skipped.map((s) => ({ id: s.dish_id, name: s.name, reason: s.reason })) },
          { status: 409 },
        );
      }
      return NextResponse.json({ error: r.message }, { status: 409 });
    }
    await attachOrder(link.tokenHash, r.order.id);
    return NextResponse.json({ orderNumber: r.order.number, total: r.order.total, payment, payUrl: r.payUrl ?? null });
  } catch (e) {
    await releaseLink(link.tokenHash);
    console.error("[mini shop] order failed:", e);
    return NextResponse.json({ error: "Couldn't place the order right now. Please try again." }, { status: 500 });
  }
}
