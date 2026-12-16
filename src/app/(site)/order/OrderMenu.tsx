"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/CartProvider";
import { DishPhoto, FoodMark } from "@/components/ui";
import { WhatsAppIcon } from "@/components/WhatsApp";
import { DIET, type Category, type OrderableDish } from "@/lib/menu";
import { track } from "@/lib/track";
import styles from "./order.module.css";

export function OrderMenu({ categories, whatsapp = false }: { categories: Category[]; whatsapp?: boolean }) {
  const [cat, setCat] = useState("all");
  const { cart, change, priced, menu } = useCart();

  const tabs = [{ id: "all", label: "All dishes" }, ...categories.filter((c) => menu.some((d) => d.category === c.id))];
  const heading = tabs.find((c) => c.id === cat)?.label ?? "All dishes";
  // "All dishes" is grouped under category headings; a single category is one group.
  const groups = tabs
    .filter((c) => c.id !== "all" && (cat === "all" || c.id === cat))
    .map((c) => ({ id: c.id, label: c.label, items: menu.filter((d) => d.category === c.id) }))
    .filter((g) => g.items.length > 0);
  const add = (id: string, name: string) => {
    if (!cart[id]) track("add_to_cart", { target: name });
    change(id, 1);
  };

  const renderItem = (d: OrderableDish) => {
    const qty = cart[d.id] ?? 0;
    return (
      <div key={d.id} className={styles.item}>
        <DishPhoto src={d.image} className={styles.itemPhoto} />
        <div className={styles.itemInfo}>
          <div className={styles.itemName}>
            <FoodMark diet={d.diet} />
            <span>{d.name}</span>
          </div>
          <span className={styles.itemDesc}>
            {DIET[d.diet].label}
            {d.description && ` · ${d.description}`}
          </span>
          <span className={styles.itemPrice}>₹{d.price}</span>
        </div>
        {whatsapp && (
          <a
            href={`/order/${d.id}`}
            className={styles.waBtn}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Order ${d.name} on WhatsApp`}
            title="Order on WhatsApp"
            data-track="whatsapp"
            data-track-target={d.name}
          >
            <WhatsAppIcon size={22} />
          </a>
        )}
        {qty > 0 ? (
          <div className={styles.stepper}>
            <button type="button" aria-label={`Fewer ${d.name}`} onClick={() => change(d.id, -1)}>
              −
            </button>
            <span aria-live="polite" aria-label={`${qty} in order`}>
              {qty}
            </span>
            <button type="button" className="accent" aria-label={`More ${d.name}`} onClick={() => add(d.id, d.name)}>
              +
            </button>
          </div>
        ) : (
          <button type="button" className={`btn btn-primary ${styles.add}`} onClick={() => add(d.id, d.name)}>
            Add<span className="sr-only"> {d.name}</span>
          </button>
        )}
      </div>
    );
  };

  return (
    <section className={`container ${styles.layout}`}>
      <nav aria-label="Menu categories" className={styles.cats}>
        {tabs.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`${styles.cat} ${cat === c.id ? styles.catOn : ""}`}
            aria-pressed={cat === c.id}
            onClick={() => {
              setCat(c.id);
              track("category_filter", { target: c.label });
            }}
          >
            {c.label}
          </button>
        ))}
      </nav>

      <div className={styles.menu}>
        <h2 className={`display ${styles.menuHeading}`} aria-live="polite">
          {heading}
        </h2>
        {groups.length === 0 && <p className="subtle">No dishes are available right now. Please check back soon.</p>}
        {groups.map((g) => (
          <div key={g.id} className={styles.group}>
            {cat === "all" && <h3 className={`display ${styles.groupHeading}`}>{g.label}</h3>}
            {g.items.map((d) => renderItem(d))}
          </div>
        ))}
      </div>

      <aside aria-label="Your order" className={`summary ${styles.summary}`}>
        <h2 className="display">Your order</h2>
        {priced.lines.length === 0 && (
          <p className="subtle" style={{ margin: 0, fontSize: 14 }}>
            Nothing added yet. Pick a dish to start.
          </p>
        )}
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
        <div className="summary__row summary__row--total">
          <span>Total</span>
          <span>₹{priced.total}</span>
        </div>
        <span className="summary__note">Delivery charge, if any, is told to you on the confirmation call.</span>
        {priced.count > 0 ? (
          <Link href="/checkout" className="btn btn-primary btn-lg btn-block" data-track="checkout_start" data-track-target="order-summary">
            Continue to checkout →
          </Link>
        ) : (
          <button type="button" className="btn btn-primary btn-lg btn-block" disabled>
            Continue to checkout →
          </button>
        )}
      </aside>
    </section>
  );
}
