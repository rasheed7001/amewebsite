import { NextResponse } from "next/server";
import { GST_RATE, validateOrder, type OrderRequest } from "@/lib/order";
import { createOrder, getOrderableDishes } from "@/lib/repo";

/**
 * Receives a website order. Validates it, then creates the order and its items
 * in one database transaction (create_order), re-pricing every dish from the
 * database. The kitchen sees it in Admin → Orders and confirms it by phone.
 */
export async function POST(req: Request) {
  let body: Partial<OrderRequest>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ errors: { form: "Invalid request." } }, { status: 400 });
  }

  const menu = await getOrderableDishes();
  const errors = validateOrder(body, menu);
  if (Object.keys(errors).length) {
    return NextResponse.json({ errors }, { status: 422 });
  }

  const order = body as OrderRequest;
  try {
    const result = await createOrder({
      source: "website",
      name: order.name,
      phone: order.phone,
      mode: order.mode,
      payment: order.payment,
      address: order.address ?? null,
      details: { car: order.car, time: order.time, note: order.note },
      taxRate: GST_RATE,
      items: Object.entries(order.cart)
        .filter(([, qty]) => qty > 0)
        .map(([dish_id, qty]) => ({ dish_id, qty })),
    });

    // Something sold out or was switched off between page load and checkout.
    if (!result.order || result.skipped.length) {
      const names = result.skipped.map((s) => `${s.name} (${s.reason})`).join(", ");
      return NextResponse.json(
        { errors: { cart: `Some dishes changed while you were ordering: ${names}. Please go back to the menu and check your order.` } },
        { status: 409 },
      );
    }

    console.log(`[order] ${result.order.number} · website · ₹${result.order.total}`);
    return NextResponse.json({ orderNumber: result.order.number, total: result.order.total });
  } catch (e) {
    console.error("[order]", e instanceof Error ? e.message : e);
    return NextResponse.json({ errors: { form: "We couldn't save your order. Please try again or call us." } }, { status: 500 });
  }
}
