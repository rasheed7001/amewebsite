import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui";
import { site } from "@/lib/site";
import { CheckoutForm } from "./CheckoutForm";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false },
};

export default function CheckoutPage() {
  return (
    <>
      <header className="site-header">
        <div className="container site-header__inner">
          <Link href="/" aria-label={`${site.name} home`}>
            <Logo size={64} priority />
          </Link>
          <Link href="/order" className="accent" style={{ fontWeight: 700 }}>
            ← Back to menu
          </Link>
        </div>
      </header>
      <main>
        <CheckoutForm />
      </main>
    </>
  );
}
