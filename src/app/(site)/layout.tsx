import { Analytics } from "@/components/Analytics";
import { CartProvider } from "@/components/CartProvider";
import { Splash } from "@/components/Splash";
import { getOrderableDishes } from "@/lib/repo";

// Menu, prices and offers come from the database, so render on each request.
export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Splash />
      <Analytics />
      <CartProvider menu={await getOrderableDishes()}>{children}</CartProvider>
    </>
  );
}
