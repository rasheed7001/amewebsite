import Link from "next/link";
import { Footer } from "@/components/Footer";
import { BannerCarousel } from "@/components/BannerCarousel";
import { WhatsAppButton } from "@/components/WhatsApp";
import { AppLink, DishPhoto, FoodMark, Logo } from "@/components/ui";
import { DIET, formatPrice } from "@/lib/menu";
import { getFeaturedDishes, getLiveBanners } from "@/lib/repo";
import { site } from "@/lib/site";
import { whatsappChatUrl } from "@/lib/whatsapp/link";
import styles from "./home.module.css";

const highlights = [
  { title: "Open till 2 AM", body: "Every night from 7 PM, for the after-movie and after-shift crowd." },
  { title: "Served to your car", body: "Park outside on TTK Road and we bring it to you." },
  { title: "Veg, egg & non-veg", body: "Chettinad and North Indian, about ₹400 for two." },
];

const steps = [
  { title: "Pick your dishes", body: "Add from the menu and place the order with your name and phone." },
  { title: "We call to confirm", body: "A quick call to check the order, the address and the time." },
  {
    title: "Delivered, or ready for you",
    body: `Our rider brings it within ${site.deliveryArea}, or collect it at the counter or your car. Pay cash or UPI.`,
  },
];

export default async function HomePage() {
  const [featured, banners] = await Promise.all([getFeaturedDishes(), getLiveBanners()]);
  const wa = whatsappChatUrl();
  const waOrder = whatsappChatUrl("order"); // the QR code below opens this same chat
  return (
    <>
      <header className="site-header site-header--home">
        <div className="container site-header__inner">
          <Link href="/" aria-label={`${site.name} home`}>
            <Logo size={76} priority />
          </Link>
          <nav aria-label="Main" className="site-nav">
            <a href="#menu">Menu</a>
            <Link href="/order">Order online</Link>
            <a href="#story">About</a>
            <a href="#visit">Find us</a>
          </nav>
          <Link href="/order" className="btn btn-primary" data-track="cta_order" data-track-target="header">
            Order now
          </Link>
        </div>
      </header>

      <main>
        <BannerCarousel banners={banners} />

        {/* Hero */}
        <section id="top" className={`container ${styles.hero}`}>
          <div className={styles.heroText}>
            <span className="badge-open">Open tonight · {site.hours.label}</span>
            <h1 className={`display ${styles.heroTitle}`}>
              Chennai&apos;s
              <br />
              <span className="accent">after-midnight</span>
              <br />
              kitchen.
            </h1>
            <span className={styles.eyebrow}>
              {site.tagline} · since {site.foundedYear}
            </span>
            <p className={styles.lede}>
              Hot kothu parathas, dosas and Chettinad curries on TTK Road, Alwarpet — long after the rest of the city has
              shut its kitchens.
            </p>
            <div className={styles.row}>
              <Link href="/order" className="btn btn-primary btn-lg" data-track="cta_order" data-track-target="hero">
                Order online
              </Link>
              {wa && <WhatsAppButton href={wa} trackTarget="hero" className="btn btn-outline btn-lg" />}
              <a href="#visit" className="btn btn-outline btn-lg" data-track="directions" data-track-target="hero">
                Get directions →
              </a>
            </div>
            <div className={`${styles.row} ${styles.alsoOn}`}>
              Also on
              <AppLink app="Swiggy" />
              <AppLink app="Zomato" />
            </div>
          </div>

          <div className={styles.heroPhoto}>
            <svg width="230" height="230" viewBox="0 0 64 64" fill="none" stroke="#D08B57" strokeWidth="1.1" aria-hidden="true">
              <circle cx="32" cy="34" r="24" />
              <circle cx="32" cy="34" r="16" strokeDasharray="2 3" />
              <path d="M24 12c0-4 4-4 4-8M34 12c0-4 4-4 4-8" />
            </svg>
            <span className={styles.photoCaption}>Photo: kothu on the tawa, late at night</span>
          </div>
        </section>

        {/* Copper strip */}
        <section className={styles.strip} aria-label="Highlights">
          <div className={`container ${styles.stripGrid}`}>
            {highlights.map((h) => (
              <div key={h.title} className={styles.stripItem}>
                <span className={`display ${styles.stripTitle}`}>{h.title}</span>
                <span>{h.body}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Midnight menu */}
        <section id="menu" className={`container ${styles.section}`}>
          <div className={styles.sectionHead}>
            <div className={styles.stack}>
              <h2 className={`display ${styles.h2}`}>The midnight menu</h2>
              <p className={`muted ${styles.p}`}>What the late-night regulars come back for.</p>
            </div>
            <Link href="/order" className="accent" style={{ fontWeight: 700 }} data-track="cta_order" data-track-target="see-menu">
              See full menu →
            </Link>
          </div>
          <div className={styles.dishGrid}>
            {featured.map((d) => (
              <article key={d.id} className={styles.dishCard}>
                <DishPhoto src={d.image} className={styles.dishPhoto} />
                <div className={styles.dietRow}>
                  <FoodMark diet={d.diet} />
                  <span className="subtle">{DIET[d.diet].label}</span>
                </div>
                <div className={styles.dishNameRow}>
                  <h3 className={styles.dishName}>{d.name}</h3>
                  <span className={styles.price}>{formatPrice(d.price)}</span>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Order straight from us */}
        <section id="order" className={styles.orderBand}>
          <div className={`container ${styles.section}`}>
            <div className={styles.sectionHead}>
              <div className={styles.stack} style={{ maxWidth: 640 }}>
                <h2 className={`display ${styles.h2}`}>Order straight from us</h2>
                <p className={`muted ${styles.p}`}>
                  No app to download and no online payment. Order on this site and we take it from there.
                </p>
              </div>
              <div className={styles.row}>
                <Link href="/order" className="btn btn-primary btn-lg" data-track="cta_order" data-track-target="how-it-works">
                  Start your order →
                </Link>
                {wa && <WhatsAppButton href={wa} trackTarget="how-it-works" className="btn btn-outline btn-lg" />}
              </div>
              {waOrder && (
                <a href={waOrder} className={styles.qrCard} target="_blank" rel="noopener noreferrer" data-track="whatsapp" data-track-target="qr">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/images/whatsapp-qr.svg" alt="QR code: order on WhatsApp" width={132} height={132} className={styles.qrImg} />
                  <span className={styles.qrText}>
                    <strong>Scan to order on WhatsApp</strong>
                    <span className="muted">Point your phone camera here. WhatsApp opens and our bot sends you the menu.</span>
                  </span>
                </a>
              )}
            </div>
            <ol className={styles.steps}>
              {steps.map((s, i) => (
                <li key={s.title} className={styles.step}>
                  <span className={`display ${styles.stepNum}`}>{i + 1}</span>
                  <span className={styles.stepTitle}>{s.title}</span>
                  <span className={`muted ${styles.stepBody}`}>{s.body}</span>
                </li>
              ))}
            </ol>
            <p className={`subtle ${styles.outside}`}>
              Outside our delivery area? Find us on <AppLink app="Swiggy" className={styles.inlineLink} /> and{" "}
              <AppLink app="Zomato" className={styles.inlineLink} />.
            </p>
          </div>
        </section>

        {/* Our story */}
        <section id="story" className={`container ${styles.section} ${styles.story}`}>
          <div className={`photo-placeholder ${styles.storyPhoto}`}>Photo: the shopfront on TTK Road at night</div>
          <div className={styles.storyText}>
            <span className={styles.kicker}>Our story</span>
            <h2 className={`display ${styles.storyTitle}`}>{site.story.headline}</h2>
            <p className={`muted ${styles.storyBody}`}>{site.story.body}</p>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
