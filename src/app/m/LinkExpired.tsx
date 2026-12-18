import { waConfig } from "@/lib/whatsapp/config";
import { WhatsAppIcon } from "@/components/WhatsApp";
import styles from "./m.module.css";

/** Shown for an expired, used or unknown mini-shop link. */
export function LinkExpired({ reason }: { reason: "invalid" | "expired" | "used" }) {
  const { displayNumber, businessName } = waConfig();
  const wa = displayNumber ? `https://wa.me/${displayNumber}?text=${encodeURIComponent("Hi! I'd like to order")}` : null;
  return (
    <main className={styles.center}>
      <img src="/logo.png" alt={businessName} width={96} height={96} className={styles.centerLogo} />
      <h1 className={styles.centerTitle}>{reason === "used" ? "This link was already used" : "Link expired"}</h1>
      <p className={styles.muted}>
        {reason === "used"
          ? "An order was already placed with this link. Message us on WhatsApp for a new one."
          : "Link expired, message us on WhatsApp for a new one."}
      </p>
      {wa && (
        <a href={wa} className={styles.primaryBtn}>
          <WhatsAppIcon size={22} /> Message us on WhatsApp
        </a>
      )}
    </main>
  );
}
