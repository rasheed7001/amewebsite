import { NextResponse } from "next/server";
import { priceCart, validateOrder, type OrderRequest } from "@/lib/order";
import { getOrderableDishes, insertOrder } from "@/lib/repo";

/**
 * Receives a web order.
 *
 * OPEN ITEM (design doc): how web orders reach the kitchen — email, WhatsApp,
 * an order screen or a printer — is not decided yet. Until it is, this route
 * validates the order, re-prices it from the menu on the server, saves it
 * (visible in Admin → Orders) and logs it. Add the chosen channel to
 * `deliverToKitchen`.
 */
export async function POST(req: Request) {
  let body: Partial<OrderRequest>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ errors: { form: "Invalid request." } }, { status: 400 });
  }

  const menu = getOrderableDishes();
  const errors = validateOrder(body, menu);
  if (Object.keys(errors).length) {
    return NextResponse.json({ errors }, { status: 422 });
  }

  const order = body as OrderRequest;
  const priced = priceCart(order.cart, menu);
  const orderNumber = makeOrderNumber();
  const placedAt = new Date().toISOString();

  insertOrder({
    number: orderNumber,
    createdAt: placedAt,
    name: order.name,
    phone: order.phone,
    mode: order.mode,
    payment: order.payment,
    total: priced.total,
    details: { address: order.address, car: order.car, time: order.time, note: order.note, ...priced },
  });

  await deliverToKitchen({
    orderNumber,
    placedAt,
    customer: { name: order.name, phone: order.phone },
    mode: order.mode,
    address: order.address,
    car: order.car,
    time: order.time,
    note: order.note,
    payment: order.payment,
    ...priced,
  });

  return NextResponse.json({ orderNumber, total: priced.total });
}

// OPEN ITEM: order-number format. Placeholder: MX-<HHMM>-<4 random digits>, in IST.
function makeOrderNumber() {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const hhmm = ist.toISOString().slice(11, 16).replace(":", "");
  const rand = Math.floor(Math.random() * 10000).toString().padStart(4, "0");
  return `MX-${hhmm}-${rand}`;
}

async function deliverToKitchen(order: Record<string, unknown>) {
  console.log("[new order]", JSON.stringify(order, null, 2));
}
