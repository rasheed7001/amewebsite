import type { OrderableDish } from "./menu";

export const GST_RATE = 0.05;
export const MAX_QTY = 20;

export type Cart = Record<string, number>; // dishId -> quantity

export type Mode = "delivery" | "pickup" | "car";
export type Payment = "cash" | "upi";

export const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "delivery", label: "Delivery", hint: "Our own rider brings it" },
  { id: "pickup", label: "Takeaway", hint: "Collect at the counter" },
  { id: "car", label: "To my car", hint: "Park outside on TTK Road" },
];

export const PAYMENTS: { id: Payment; label: string; phrase: string }[] = [
  { id: "cash", label: "Cash", phrase: "in cash" },
  { id: "upi", label: "UPI on arrival", phrase: "by UPI" },
];

export const TIMES = ["As soon as possible", "11:30 PM", "12:00 AM", "12:30 AM", "1:00 AM"];

export interface OrderLine {
  id: string;
  name: string;
  qty: number;
  sum: number;
}

/** Prices always come from the menu, never from the client. */
export function priceCart(cart: Cart, menu: OrderableDish[]) {
  const lines: OrderLine[] = menu.filter((d) => (cart[d.id] ?? 0) > 0).map((d) => ({
    id: d.id,
    name: d.name,
    qty: cart[d.id],
    sum: d.price * cart[d.id],
  }));
  const subtotal = lines.reduce((t, l) => t + l.sum, 0);
  const tax = Math.round(subtotal * GST_RATE);
  const count = lines.reduce((t, l) => t + l.qty, 0);
  return { lines, subtotal, tax, total: subtotal + tax, count };
}

export interface OrderRequest {
  cart: Cart;
  mode: Mode;
  payment: Payment;
  name: string;
  phone: string;
  address?: string;
  car?: string;
  time: string;
  note?: string;
}

export interface OrderResponse {
  orderNumber: string;
  total: number;
}

/** Returns a map of field -> message; empty when the order is valid. */
export function validateOrder(o: Partial<OrderRequest>, menu: OrderableDish[]): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!o.name?.trim()) errors.name = "Please enter your name.";
  const digits = (o.phone ?? "").replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13) errors.phone = "Please enter a phone number we can call.";
  if (o.mode === "delivery" && !o.address?.trim()) errors.address = "Please enter the delivery address.";
  if (o.mode === "car" && !o.car?.trim()) errors.car = "Please tell us your car number and colour.";
  if (!o.mode || !MODES.some((m) => m.id === o.mode)) errors.mode = "Choose how you want it.";
  if (!o.payment || !PAYMENTS.some((p) => p.id === o.payment)) errors.payment = "Choose how you'll pay.";
  if (!o.cart || typeof o.cart !== "object") errors.cart = "Your order is empty.";
  else if (Object.values(o.cart).some((q) => !Number.isInteger(q) || q < 0 || q > MAX_QTY))
    errors.cart = "Something is wrong with the quantities in your order.";
  else if (priceCart(o.cart, menu).count === 0) errors.cart = "Your order is empty.";
  for (const k of ["name", "phone", "address", "car", "time", "note"] as const) {
    if ((o[k]?.length ?? 0) > 300) errors[k] = "That's too long.";
  }
  return errors;
}
