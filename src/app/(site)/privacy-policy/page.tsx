import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/Footer";
import { Logo } from "@/components/ui";
import { site } from "@/lib/site";
import styles from "./legal.module.css";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: `How ${site.name} collects, uses and protects your information when you order on our website or on WhatsApp.`,
};

const UPDATED = "16 December 2026";

export default function PrivacyPolicyPage() {
  return (
    <>
      <header className="site-header">
        <div className="container site-header__inner">
          <Link href="/" aria-label={`${site.name} home`}>
            <Logo size={64} priority />
          </Link>
          <nav aria-label="Main" className="site-nav">
            <Link href="/">Home</Link>
            <Link href="/order">Order online</Link>
            <Link href="/#visit">Find us</Link>
          </nav>
        </div>
      </header>

      <main className={`container ${styles.legal}`}>
        <h1 className="display">Privacy policy</h1>
        <p className="subtle">Last updated: {UPDATED}</p>

        <p>
          This policy explains what information {site.name} (“we”, “us”) collects when you visit our website, order
          from us online or chat with us on WhatsApp, how we use it, and the choices you have. We collect only what we
          need to take, prepare and deliver your order.
        </p>

        <h2>Who we are</h2>
        <p>
          {site.name}, {site.address.lines.join(", ")}. Phone: <a href={site.phoneHref}>{site.phone}</a>.
        </p>

        <h2>Information we collect</h2>
        <h3>When you order on our website</h3>
        <ul>
          <li>Your name and phone number.</li>
          <li>Your delivery address, or your car number and colour for car-side service.</li>
          <li>The dishes you order, your preferred time, any note for the kitchen, and how you plan to pay.</li>
        </ul>

        <h3>When you message us on WhatsApp</h3>
        <ul>
          <li>Your WhatsApp phone number and the profile name you have set in WhatsApp.</li>
          <li>The messages you send us and the options you tap, and our replies.</li>
          <li>The delivery address you type and, if you choose to share it, your location pin.</li>
          <li>Your orders and the items in your cart.</li>
          <li>Delivery status of our messages (sent, delivered, read), which WhatsApp reports to us.</li>
        </ul>

        <h3>When you browse our website</h3>
        <p>
          We use our own simple, anonymous analytics to understand how the site is used: pages viewed, buttons tapped,
          dishes added to the cart, the website or campaign that brought you here, and your device type (mobile, tablet
          or desktop). A random ID is kept in your browser’s storage to count visits. We do not record your IP
          address, we do not use advertising or third-party tracking cookies, and this data is not linked to your name
          or phone number.
        </p>

        <h2>How we use your information</h2>
        <ul>
          <li>To take, prepare and deliver your order, and to contact you about it.</li>
          <li>To send you updates about your order on WhatsApp (confirmed, on the way, delivered or cancelled).</li>
          <li>To remember your delivery address so you don’t have to type it every time.</li>
          <li>To answer your questions when you ask for help.</li>
          <li>To keep records we are required to keep by law, such as tax records.</li>
          <li>To improve our menu and website using the anonymous analytics described above.</li>
        </ul>
        <p>
          We do not send promotional messages on WhatsApp unless you have asked us to. We do not sell or rent your
          personal information.
        </p>

        <h2>Who we share it with</h2>
        <p>We share information only with the services we need to run our ordering, and only for that purpose:</p>
        <ul>
          <li>
            <strong>Meta Platforms (WhatsApp)</strong>: delivers the messages between you and us. Your use of WhatsApp
            is also covered by WhatsApp’s own privacy policy.
          </li>
          <li>
            <strong>Supabase</strong>: securely stores our orders, menu and chat records.
          </li>
          <li>
            <strong>Hostinger</strong>: hosts our website.
          </li>
          <li>
            <strong>Our delivery staff</strong>: see your name, phone number and address to deliver your order.
          </li>
        </ul>
        <p>
          We may also disclose information if the law requires it. Payment is currently cash on delivery; if we add
          online payment, the payment provider will process your payment details and we will update this policy.
        </p>

        <h2>How long we keep it</h2>
        <p>
          We keep order records for as long as tax and accounting laws require. We keep your saved address and chat
          history only for as long as they help us serve you, and we delete them when you ask us to (see below).
          Anonymous analytics are kept to compare trends over time.
        </p>

        <h2>How we protect it</h2>
        <p>
          Your information is sent over encrypted connections (HTTPS) and stored in a database that only our server
          and authorised staff can access. Staff sign in with individual accounts.
        </p>

        <h2 id="data-deletion">Your choices and deleting your data</h2>
        <p>You can ask us to show you, correct or delete the personal information we hold about you. To do this:</p>
        <ul>
          <li>
            Send the message <strong>“Delete my data”</strong> to our WhatsApp number, or
          </li>
          <li>
            call us on <a href={site.phoneHref}>{site.phone}</a>, or visit us at the restaurant.
          </li>
        </ul>
        <p>
          We will confirm it is you (for example, by replying from the same WhatsApp number) and delete your saved
          address, location and chat history within 30 days, and tell you when it’s done. Order records that the law
          requires us to keep will be retained only for that purpose. You can stop receiving WhatsApp messages from us
          at any time by telling us or by blocking our number.
        </p>

        <h2>Children</h2>
        <p>Our services are not intended for children under 18, and we do not knowingly collect their information.</p>

        <h2>Changes to this policy</h2>
        <p>
          If we change this policy, we will update it on this page and change the date at the top.
        </p>

        <h2>Contact us</h2>
        <p>
          Questions about this policy or your data: call <a href={site.phoneHref}>{site.phone}</a> or write to us at{" "}
          {site.address.lines.join(", ")}.
        </p>
      </main>
      <Footer />
    </>
  );
}
