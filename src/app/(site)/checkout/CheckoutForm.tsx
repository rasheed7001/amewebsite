"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/CartProvider";
import { Logo } from "@/components/ui";
import {
  MODES,
  PAYMENTS,
  TIMES,
  validateOrder,
  type Mode,
  type OrderRequest,
  type OrderResponse,
  type Payment,
} from "@/lib/order";
import { site } from "@/lib/site";
import { track } from "@/lib/track";
import styles from "./checkout.module.css";

type Fields = { name: string; phone: string; address: string; car: string; time: string; note: string };

export function CheckoutForm() {
  const { cart, ready, priced, clear, menu } = useCart();
  const [mode, setMode] = useState<Mode>("delivery");
  const [payment, setPayment] = useState<Payment>("cash");
  const [fields, setFields] = useState<Fields>({ name: "", phone: "", address: "", car: "", time: TIMES[0], note: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [placed, setPlaced] = useState<(OrderResponse & { payment: Payment }) | null>(null);

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setFields((f) => ({ ...f, [k]: e.target.value }));

  async function placeOrder(e: React.FormEvent) {
    e.preventDefault();
    const order: OrderRequest = {
      cart,
      mode,
      payment,
      name: fields.name.trim(),
      phone: fields.phone.trim(),
      address: mode === "delivery" ? fields.address.trim() : undefined,
      car: mode === "car" ? fields.car.trim() : undefined,
      time: fields.time,
      note: fields.note.trim() || undefined,
    };
    const found = validateOrder(order, menu);
    setErrors(found);
    if (Object.keys(found).length) {
      const first = Object.keys(found)[0];
      document.getElementById(`f-${first}`)?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(order),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors(data.errors ?? { form: "Something went wrong. Please try again or call us." });
        return;
      }
      setPlaced({ ...(data as OrderResponse), payment });
      track("order_placed", { target: mode, value: (data as OrderResponse).total });
      clear();
      window.scrollTo({ top: 0 });
    } catch {
      setErrors({ form: `We couldn't send your order. Please try again or call us on ${site.phone}.` });
    } finally {
      setSubmitting(false);
    }
  }

  /* ---------- Confirmation ---------- */
  if (placed) {
    const payPhrase = PAYMENTS.find((p) => p.id === placed.payment)!.phrase;
    return (
      <section className={styles.done} aria-live="polite">
        <Logo size={120} decorative />
        <h1 className="display" style={{ fontSize: 40 }}>
          Order received
        </h1>
        <p className="muted" style={{ fontSize: 17, lineHeight: 1.6, margin: 0 }}>
          Order #{placed.orderNumber} · ₹{placed.total} to pay {payPhrase}. We&apos;ll call you shortly to confirm and give
          you the time.
        </p>
        <p className="subtle" style={{ fontSize: 15, margin: 0 }}>
          Questions? Call us on <a href={site.phoneHref}>{site.phone}</a>.
        </p>
        <div className={styles.doneActions}>
          <Link href="/" className="btn btn-outline btn-lg">
            Back to home
          </Link>
          <Link href="/order" className="btn btn-primary btn-lg">
            Order something else
          </Link>
        </div>
      </section>
    );
  }

  /* ---------- Empty cart ---------- */
  if (ready && priced.count === 0) {
    return (
      <section className={styles.done}>
        <h1 className="display" style={{ fontSize: 40 }}>
          Your order is empty
        </h1>
        <p className="muted" style={{ fontSize: 17, margin: 0 }}>
          Pick a few dishes from the menu first.
        </p>
        <Link href="/order" className="btn btn-primary btn-lg">
          Go to the menu →
        </Link>
      </section>
    );
  }

  /* ---------- Form ---------- */
  return (
    <form className={`container ${styles.layout}`} onSubmit={placeOrder} noValidate>
      <div className={styles.form}>
        <h1 className={`display ${styles.title}`}>Checkout</h1>

        <fieldset className={styles.fieldset}>
          <legend className={`display ${styles.legend}`}>How do you want it?</legend>
          <div className={styles.modes} role="radiogroup" aria-label="How do you want it?">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={mode === m.id}
                className={`${styles.mode} ${mode === m.id ? styles.modeOn : ""}`}
                onClick={() => setMode(m.id)}
              >
                <span className={styles.modeLabel}>{m.label}</span>
                <span className={styles.modeHint}>{m.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className={`${styles.fieldset} ${styles.details}`}>
          <legend className={`display ${styles.legend}`}>Your details</legend>
          <Field id="name" label="Name" error={errors.name}>
            <input id="f-name" type="text" autoComplete="name" value={fields.name} onChange={set("name")} />
          </Field>
          <Field id="phone" label="Phone (we'll call to confirm)" error={errors.phone}>
            <input id="f-phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="+91" value={fields.phone} onChange={set("phone")} />
          </Field>

          {mode === "delivery" && (
            <Field
              id="address"
              label="Delivery address"
              error={errors.address}
              wide
              hint={`We deliver within ${site.deliveryArea}. Outside it? Use Swiggy or Zomato.`}
            >
              <textarea
                id="f-address"
                rows={2}
                autoComplete="street-address"
                placeholder="House / flat, street, landmark"
                value={fields.address}
                onChange={set("address")}
              />
            </Field>
          )}

          {mode === "car" && (
            <Field id="car" label="Car number and colour" error={errors.car} wide>
              <input id="f-car" type="text" placeholder="e.g. TN 09 AB 1234 · white" value={fields.car} onChange={set("car")} />
            </Field>
          )}

          <Field id="time" label="When">
            <select id="f-time" value={fields.time} onChange={set("time")}>
              {TIMES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field id="note" label="Note for the kitchen">
            <input id="f-note" type="text" maxLength={200} placeholder="e.g. extra salna, less spicy" value={fields.note} onChange={set("note")} />
          </Field>
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend className={`display ${styles.legend}`}>Pay when it arrives</legend>
          <div className={styles.pays} role="radiogroup" aria-label="Pay when it arrives">
            {PAYMENTS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={payment === p.id}
                className={`${styles.pay} ${payment === p.id ? styles.payOn : ""}`}
                onClick={() => setPayment(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <span className="subtle" style={{ fontSize: 13 }}>
            No online payment needed. Pay our rider or at the counter.
          </span>
        </fieldset>
      </div>

      <aside aria-label="Order summary" className={`summary ${styles.summary}`}>
        <h2 className="display">Order summary</h2>
        {priced.lines.map((l) => (
          <div key={l.id} className="summary__row">
            <span>
              {l.qty} × {l.name}
            </span>
            <span style={{ fontWeight: 600 }}>₹{l.sum}</span>
          </div>
        ))}
        <div className="summary__rule" />
        <div className="summary__row summary__row--muted">
          <span>Item total</span>
          <span>₹{priced.subtotal}</span>
        </div>
        <div className="summary__row summary__row--muted">
          <span>GST (5%)</span>
          <span>₹{priced.tax}</span>
        </div>
        {mode === "delivery" && (
          <div className="summary__row summary__row--muted">
            <span>Delivery charge</span>
            <span>{site.deliveryChargeLabel}</span>
          </div>
        )}
        <div className="summary__row summary__row--total" style={{ fontSize: 18 }}>
          <span>To pay</span>
          <span>₹{priced.total}</span>
        </div>
        {(errors.form || errors.cart) && (
          <p role="alert" className={styles.formError}>
            {errors.form || errors.cart}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={submitting || !ready}>
          {submitting ? "Placing order…" : "Place order"}
        </button>
        <span className="summary__note">By placing the order you agree to take a confirmation call on the number above.</span>
      </aside>
    </form>
  );
}

function Field({
  id,
  label,
  error,
  hint,
  wide,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  wide?: boolean;
  children: React.ReactElement;
}) {
  return (
    <div className={`${styles.field} ${wide ? styles.wide : ""} ${error ? styles.invalid : ""}`}>
      <label htmlFor={`f-${id}`}>{label}</label>
      {children}
      {hint && <span className={styles.hint}>{hint}</span>}
      {error && (
        <span role="alert" className={styles.error}>
          {error}
        </span>
      )}
    </div>
  );
}
