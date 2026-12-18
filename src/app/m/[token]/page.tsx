import type { Metadata, Viewport } from "next";
import { GST_RATE, MAX_QTY } from "@/lib/order";
import { getCategories, getOrderableDishes } from "@/lib/repo";
import { waConfig } from "@/lib/whatsapp/config";
import { resolveLink } from "@/lib/whatsapp/links";
import { paymentOptions } from "@/lib/whatsapp/orders";
import { LinkExpired } from "../LinkExpired";
import { MiniShop, type ShopCategory } from "./MiniShop";

export const metadata: Metadata = { title: "Order", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#0A0A0A", width: "device-width", initialScale: 1 };
export const dynamic = "force-dynamic";

/** The mini shop opened from the "🛍️ Order Now" button on WhatsApp. No login: the one-time link is the key. */
export default async function MiniShopPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await resolveLink(token);
  if (!link.ok) return <LinkExpired reason={link.reason} />;

  const [categories, dishes] = await Promise.all([getCategories(), getOrderableDishes()]);
  const groups: ShopCategory[] = categories
    .map((c) => ({
      id: c.id,
      label: c.label,
      dishes: dishes
        .filter((d) => d.category === c.id)
        .map((d) => ({
          id: d.id,
          name: d.name,
          price: d.price,
          diet: d.diet,
          description: d.description,
          image: d.image,
          max: Math.min(MAX_QTY, d.stock ?? MAX_QTY),
        })),
    }))
    .filter((c) => c.dishes.length);

  const cfg = waConfig();
  return (
    <MiniShop
      token={token}
      categories={groups}
      customerName={link.customer.name}
      savedAddress={link.customer.savedAddress}
      deliveryCharge={cfg.deliveryCharge}
      gstRate={GST_RATE}
      payments={paymentOptions()}
      businessName={cfg.businessName}
      whatsappUrl={cfg.displayNumber ? `https://wa.me/${cfg.displayNumber}` : null}
      expiresAt={link.expiresAt}
    />
  );
}
