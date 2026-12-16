import type { Metadata } from "next";
import Link from "next/link";
import { CartButton } from "@/components/CartButton";
import { AppLink, Logo } from "@/components/ui";
import { WhatsAppButton } from "@/components/WhatsApp";
import { getCategories } from "@/lib/repo";
import { site } from "@/lib/site";
import { whatsappChatUrl } from "@/lib/whatsapp/link";
import { OrderMenu } from "./OrderMenu";
import styles from "./order.module.css";

export const metadata: Metadata = {
  title: "Order online",
  description: `Order from ${site.name} for delivery, takeaway or to your car. Pay cash or UPI on arrival.`,
};

export default async function OrderPage() {
  const wa = whatsappChatUrl();
  return (
    <>
      <header className="site-header">
        <div className="container site-header__inner">
          <Link href="/" aria-label={`${site.name} home`}>
            <Logo size={64} priority />
          </Link>
          <nav aria-label="Main" className="site-nav">
            <Link href="/">Home</Link>
            <Link href="/order" aria-current="page">
              Order online
            </Link>
            <Link href="/#visit">Find us</Link>
          </nav>
          <CartButton />
        </div>
      </header>

      <main>
        <section className={`container ${styles.intro}`}>
          <div className={styles.introText}>
            <span className="badge-open">Taking orders · {site.hours.label}</span>
            <h1 className={`display ${styles.title}`}>Order online</h1>
            <p className={`muted ${styles.lede}`}>
              Pick your dishes and place the order here. We call you to confirm, then deliver it ourselves within{" "}
              {site.deliveryArea}, or have it ready for pickup or at your car. Pay cash or UPI when it reaches you.
            </p>
          </div>
          <div className={styles.apps}>
            <span className="subtle" style={{ fontSize: 13 }}>
              {wa ? "Prefer WhatsApp or a delivery app?" : "Prefer a delivery app?"}
            </span>
            <div className={styles.appsRow}>
              {wa && <WhatsAppButton href={wa} trackTarget="order-page" className={`btn btn-outline ${styles.appBtn}`} />}
              <AppLink app="Swiggy" prefix="Order on " className={`btn btn-dashed ${styles.appBtn}`} />
              <AppLink app="Zomato" prefix="Order on " className={`btn btn-dashed ${styles.appBtn}`} />
            </div>
          </div>
        </section>

        <OrderMenu categories={await getCategories()} whatsapp={!!wa} />
      </main>
    </>
  );
}
