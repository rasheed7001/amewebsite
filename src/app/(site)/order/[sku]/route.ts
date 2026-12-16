import { NextResponse } from "next/server";
import { getDish } from "@/lib/repo";
import { isOrderable } from "@/lib/menu";
import { waConfig } from "@/lib/whatsapp/config";

/**
 * /order/<dish-id> → opens WhatsApp with a ready-made message. The bot spots the
 * [dish-id] at the end and shows that dish with "Add" buttons.
 * Falls back to the website order page when WhatsApp isn't set up.
 */
export async function GET(req: Request, ctx: { params: Promise<{ sku: string }> }) {
  const { sku } = await ctx.params;
  const { displayNumber } = waConfig();
  const fallback = new URL("/order", req.url);
  if (!/^[a-z0-9-]{1,60}$/.test(sku) || !displayNumber) return NextResponse.redirect(fallback, 302);

  const dish = await getDish(sku).catch(() => null);
  if (!dish || !isOrderable(dish)) return NextResponse.redirect(fallback, 302);

  const text = `Hi! I'd like to order ${dish.name} [${dish.id}]`;
  return NextResponse.redirect(`https://wa.me/${displayNumber}?text=${encodeURIComponent(text)}`, 302);
}
