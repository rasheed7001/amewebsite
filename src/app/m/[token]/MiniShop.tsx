"use client";

import { useMemo, useRef, useState } from "react";
import styles from "../m.module.css";

export interface ShopDish {
  id: string;
  name: string;
  price: number;
  diet: "veg" | "egg" | "non";
  description: string;
  image: string | null;
  max: number;
}
export interface ShopCategory {
  id: string;
  label: string;
  dishes: ShopDish[];
}

const DIET = {
  veg: { label: "Veg", color: "#2E9E5B" },
  egg: { label: "Egg", color: "#E0A526" },
  non: { label: "Non-veg", color: "#D2453F" },
} as const;

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

type Step = "menu" | "checkout" | "done" | "expired";

export function MiniShop(props: {
  token: string;
  categories: ShopCategory[];
  customerName: string | null;
  savedAddress: string | null;
  deliveryCharge: number;
  gstRate: number;
  payments: { cod: boolean; online: boolean };
  businessName: string;
  whatsappUrl: string | null;
  expiresAt: string;
}) {
  const { categories, payments } = props;
  const [cart, setCart] = useState<Record<string, number>>({});
  const [step, setStep] = useState<Step>("menu");
  const [active, setActive] = useState(categories[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [addrMode, setAddrMode] = useState<"saved" | "new">(props.savedAddress ? "saved" : "new");
  const [addrText, setAddrText] = useState("");
  const [note, setNote] = useState("");
  const [payment, setPayment] = useState<"online" | "cod" | "">(payments.online ? "online" : payments.cod ? "cod" : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ number: string; total: number } | null>(null);
  const sections = useRef<Record<string, HTMLElement | null>>({});
  const tabsRef = useRef<HTMLDivElement | null>(null);

  const all = useMemo(() => categories.flatMap((c) => c.dishes), [categories]);
  const byId = useMemo(() => new Map(all.map((d) => [d.id, d])), [all]);

  const lines = Object.entries(cart)
    .map(([id, qty]) => ({ dish: byId.get(id)!, qty }))
    .filter((l) => l.dish && l.qty > 0);
  const count = lines.reduce((t, l) => t + l.qty, 0);
  const subtotal = lines.reduce((t, l) => t + l.dish.price * l.qty, 0);
  const tax = Math.round(subtotal * props.gstRate);
  const delivery = lines.length ? props.deliveryCharge : 0;
  const total = subtotal + tax + delivery;

  const change = (d: ShopDish, delta: number) =>
    setCart((c) => {
      const q = Math.max(0, Math.min(d.max, (c[d.id] ?? 0) + delta));
      const next = { ...c };
      if (q) next[d.id] = q;
      else delete next[d.id];
      return next;
    });

  const q = query.trim().toLowerCase();
  const results = q ? all.filter((d) => d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q)) : [];

  function jump(id: string) {
    setActive(id);
    setQuery("");
    const el = sections.current[id];
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 118, behavior: "smooth" });
    tabsRef.current?.querySelector(`[data-cat="${id}"]`)?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }

  async function placeOrder() {
    setError(null);
    if (addrMode === "new" && addrText.trim().length < 8) return setError("Please enter your full delivery address (door / flat no., street, area, landmark).");
    if (!payment) return setError("Choose how you'll pay.");
    setBusy(true);
    try {
      const res = await fetch(`/api/m/${props.token}/order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cart,
          address: addrMode === "saved" ? { saved: true } : { text: addrText.trim() },
          note: note.trim(),
          payment,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 410) return setStep("expired");
      if (!res.ok) {
        if (Array.isArray(data.skipped) && data.skipped.length) {
          // Drop what can't be ordered and let them review.
          setCart((c) => {
            const next = { ...c };
            for (const s of data.skipped) delete next[s.id];
            return next;
          });
          setError(`${data.error} Removed: ${data.skipped.map((s: { name: string; reason: string }) => `${s.name} (${s.reason})`).join(", ")}.`);
        } else setError(data.error ?? "Something went wrong. Please try again.");
        return;
      }
      if (data.payUrl) {
        window.location.href = data.payUrl; // Razorpay
        return;
      }
      setDone({ number: data.orderNumber, total: data.total });
      setStep("done");
      window.scrollTo({ top: 0 });
    } catch {
      setError("No connection. Please check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  /* ---------- screens ---------- */

  if (step === "expired") {
    return (
      <main className={styles.center}>
        <h1 className={styles.centerTitle}>Link expired</h1>
        <p className={styles.muted}>Link expired, message us on WhatsApp for a new one.</p>
        {props.whatsappUrl && (
          <a href={props.whatsappUrl} className={styles.primaryBtn}>
            Message us on WhatsApp
          </a>
        )}
      </main>
    );
  }

  if (step === "done" && done) {
    return (
      <main className={styles.center}>
        <div className={styles.tick} aria-hidden>
          ✓
        </div>
        <h1 className={styles.centerTitle}>Order {done.number} received</h1>
        <p className={styles.muted}>
          Total {rupees(done.total)}, cash on delivery. The restaurant will confirm it shortly, and we&apos;ll message you
          on WhatsApp as soon as they do.
        </p>
        {props.whatsappUrl && (
          <a href={props.whatsappUrl} className={styles.primaryBtn}>
            Back to WhatsApp
          </a>
        )}
      </main>
    );
  }

  const dishCard = (d: ShopDish) => {
    const qty = cart[d.id] ?? 0;
    return (
      <article key={d.id} className={styles.card}>
        {d.image ? (
          <img src={d.image} alt="" loading="lazy" className={styles.photo} />
        ) : (
          <div className={styles.photo} aria-hidden>
            <span className={styles.photoInitial}>{d.name.charAt(0)}</span>
          </div>
        )}
        <div className={styles.cardBody}>
          <span className={styles.diet} style={{ color: DIET[d.diet].color }}>
            <span className={styles.dietMark} style={{ borderColor: DIET[d.diet].color }}>
              <span style={{ background: DIET[d.diet].color }} />
            </span>
            {DIET[d.diet].label}
          </span>
          <h3 className={styles.dishName}>{d.name}</h3>
          {d.description && <p className={styles.desc}>{d.description}</p>}
          <div className={styles.cardFoot}>
            <span className={styles.price}>{rupees(d.price)}</span>
            {qty === 0 ? (
              <button type="button" className={styles.addBtn} onClick={() => change(d, 1)} aria-label={`Add ${d.name}`}>
                ADD
              </button>
            ) : (
              <div className={styles.stepper}>
                <button type="button" onClick={() => change(d, -1)} aria-label={`Fewer ${d.name}`}>
                  −
                </button>
                <span aria-live="polite">{qty}</span>
                <button type="button" onClick={() => change(d, 1)} disabled={qty >= d.max} aria-label={`More ${d.name}`}>
                  +
                </button>
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  if (step === "checkout") {
    return (
      <main className={styles.page}>
        <header className={styles.topBar}>
          <button type="button" className={styles.back} onClick={() => setStep("menu")} aria-label="Back to menu">
            ←
          </button>
          <span className={styles.topTitle}>Checkout</span>
        </header>

        <section className={styles.block}>
          <h2 className={styles.blockTitle}>Your order</h2>
          {lines.map(({ dish, qty }) => (
            <div key={dish.id} className={styles.line}>
              <span className={styles.lineName}>{dish.name}</span>
              <div className={styles.stepper}>
                <button type="button" onClick={() => change(dish, -1)} aria-label={`Fewer ${dish.name}`}>
                  −
                </button>
                <span>{qty}</span>
                <button type="button" onClick={() => change(dish, 1)} disabled={qty >= dish.max} aria-label={`More ${dish.name}`}>
                  +
                </button>
              </div>
              <span className={styles.lineSum}>{rupees(dish.price * qty)}</span>
            </div>
          ))}
          {!lines.length && <p className={styles.muted}>Your cart is empty.</p>}
        </section>

        <section className={styles.block}>
          <h2 className={styles.blockTitle}>Deliver to</h2>
          {props.savedAddress && (
            <label className={styles.option}>
              <input type="radio" name="addr" checked={addrMode === "saved"} onChange={() => setAddrMode("saved")} />
              <span>
                <strong>Saved address</strong>
                <span className={styles.muted}>{props.savedAddress}</span>
              </span>
            </label>
          )}
          <label className={styles.option}>
            <input type="radio" name="addr" checked={addrMode === "new"} onChange={() => setAddrMode("new")} />
            <span>
              <strong>{props.savedAddress ? "A different address" : "Delivery address"}</strong>
            </span>
          </label>
          {addrMode === "new" && (
            <textarea
              className={styles.input}
              rows={3}
              maxLength={300}
              value={addrText}
              onChange={(e) => setAddrText(e.target.value)}
              placeholder="Door / flat no., street, area, landmark"
              autoComplete="street-address"
            />
          )}
          <input
            className={styles.input}
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note for the kitchen (optional)"
          />
        </section>

        <section className={styles.block}>
          <h2 className={styles.blockTitle}>Bill</h2>
          <div className={styles.billRow}>
            <span>Item total</span>
            <span>{rupees(subtotal)}</span>
          </div>
          <div className={styles.billRow}>
            <span>GST (5%)</span>
            <span>{rupees(tax)}</span>
          </div>
          <div className={styles.billRow}>
            <span>Delivery</span>
            <span>{delivery ? rupees(delivery) : "Free"}</span>
          </div>
          <div className={`${styles.billRow} ${styles.billTotal}`}>
            <span>To pay</span>
            <span>{rupees(total)}</span>
          </div>
        </section>

        <section className={styles.block}>
          <h2 className={styles.blockTitle}>Payment</h2>
          {payments.online && (
            <label className={styles.option}>
              <input type="radio" name="pay" checked={payment === "online"} onChange={() => setPayment("online")} />
              <span>
                <strong>Pay online</strong>
                <span className={styles.muted}>UPI, cards, netbanking · via Razorpay</span>
              </span>
            </label>
          )}
          {payments.cod && (
            <label className={styles.option}>
              <input type="radio" name="pay" checked={payment === "cod"} onChange={() => setPayment("cod")} />
              <span>
                <strong>Cash on delivery</strong>
                <span className={styles.muted}>Pay the rider when your food arrives</span>
              </span>
            </label>
          )}
          {!payments.online && !payments.cod && <p className={styles.muted}>Ordering is paused right now. Please message us on WhatsApp.</p>}
        </section>

        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}

        <div className={styles.bottomBar}>
          <button type="button" className={styles.primaryBtn} onClick={placeOrder} disabled={busy || !lines.length || !payment}>
            {busy ? "Placing order…" : payment === "online" ? `Pay ${rupees(total)}` : `Place order · ${rupees(total)}`}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <img src="/logo.png" alt="" width={44} height={44} className={styles.heroLogo} />
        <div>
          <div className={styles.heroName}>{props.businessName}</div>
          <div className={styles.muted}>
            {props.customerName ? `Ordering for ${props.customerName} · ` : ""}Delivery
          </div>
        </div>
      </header>

      <div className={styles.sticky}>
        <input
          type="search"
          className={styles.search}
          placeholder="Search dishes"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search dishes"
        />
        {!q && (
          <div className={styles.tabs} ref={tabsRef} role="tablist" aria-label="Categories">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                data-cat={c.id}
                aria-selected={active === c.id}
                className={styles.tab}
                onClick={() => jump(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {q ? (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>
            {results.length} result{results.length === 1 ? "" : "s"} for “{query.trim()}”
          </h2>
          {results.map(dishCard)}
          {!results.length && <p className={styles.muted}>Nothing matches. Try another word.</p>}
        </section>
      ) : (
        categories.map((c) => (
          <section key={c.id} className={styles.section} ref={(el) => void (sections.current[c.id] = el)}>
            <h2 className={styles.sectionTitle}>{c.label}</h2>
            {c.dishes.map(dishCard)}
          </section>
        ))
      )}

      {count > 0 && (
        <div className={styles.bottomBar}>
          <button type="button" className={styles.cartBar} onClick={() => (setStep("checkout"), window.scrollTo({ top: 0 }))}>
            <span>
              {count} item{count === 1 ? "" : "s"} · {rupees(subtotal)}
              <small> + GST{delivery ? " & delivery" : ""}</small>
            </span>
            <span>Checkout →</span>
          </button>
        </div>
      )}
    </main>
  );
}
