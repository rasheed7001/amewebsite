import type { Metadata } from "next";
import Link from "next/link";
import { MODES, PAYMENTS, type OrderLine } from "@/lib/order";
import { ORDER_STATUSES, getOrders, type StoredOrder } from "@/lib/repo";
import { ActionForm } from "../../ActionForm";
import { updateOrderAction } from "../../actions";
import styles from "../../admin.module.css";

export const metadata: Metadata = { title: "Orders" };

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const SOURCE_LABEL: Record<string, string> = { website: "Website", whatsapp: "WhatsApp chat", web_whatsapp: "WhatsApp mini shop" };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Items come from order_items; orders imported from the old site keep them in details.lines. */
function lines(o: StoredOrder) {
  if (o.items.length) return o.items.map((i) => ({ key: i.dish_id, qty: i.qty, name: i.name }));
  const old = (o.details.lines as OrderLine[] | undefined) ?? [];
  return old.map((l) => ({ key: l.id, qty: l.qty, name: l.name }));
}

function filterHref(status: string, source: string) {
  const p = new URLSearchParams();
  if (status) p.set("status", status);
  if (source) p.set("source", source);
  const q = p.toString();
  return q ? `/admin/orders?${q}` : "/admin/orders";
}

export default async function OrdersAdminPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const status = ORDER_STATUSES.includes(sp.status as never) ? (sp.status as string) : "";
  const source = ["website", "whatsapp", "web_whatsapp"].includes(sp.source ?? "") ? (sp.source as string) : "";
  const orders = await getOrders({ status: status || undefined, source: source || undefined, limit: 200 });

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.h1}>Orders</h1>
          <p className={styles.lede}>The latest 200 orders from the website and WhatsApp. Reload the page to see new ones.</p>
        </div>
      </div>

      <section className={styles.panel}>
        <div className={styles.pills} style={{ marginBottom: 10 }}>
          {["", ...ORDER_STATUSES].map((s) => (
            <Link key={s || "all"} href={filterHref(s, source)} className={`${styles.pill} ${s === status ? styles.pillAccent : ""}`}>
              {s ? cap(s) : "All statuses"}
            </Link>
          ))}
        </div>
        <div className={styles.pills} style={{ marginBottom: 16 }}>
          {["", "website", "whatsapp", "web_whatsapp"].map((s) => (
            <Link key={s || "all"} href={filterHref(status, s)} className={`${styles.pill} ${s === source ? styles.pillAccent : ""}`}>
              {s === "" ? "All channels" : SOURCE_LABEL[s]}
            </Link>
          ))}
        </div>

        {orders.length === 0 ? (
          <p className="subtle" style={{ margin: 0 }}>
            No orders here yet.
          </p>
        ) : (
          <div className={styles.items}>
            {orders.map((o) => {
              const d = o.details as { address?: string; car?: string; time?: string; note?: string };
              const address = o.address ?? d.address;
              return (
                <details key={o.id} className={styles.item}>
                  <summary className={styles.itemSummary} style={{ gridTemplateColumns: "1fr auto auto auto" }}>
                    <div className={styles.itemTitle}>
                      <span className={styles.itemName}>
                        {o.number} · {o.name || o.phone}
                      </span>
                      <span className={styles.itemMeta}>
                        {fmtTime(o.createdAt)} · {SOURCE_LABEL[o.source]} ·{" "}
                        {MODES.find((m) => m.id === o.mode)?.label ?? cap(o.mode)}
                      </span>
                    </div>
                    <div className={styles.pills}>
                      <span className={`${styles.pill} ${o.status === "cancelled" ? styles.pillOff : o.status === "pending" ? styles.pillAccent : styles.pillOn}`}>
                        {cap(o.status)}
                      </span>
                      <span className={styles.pill}>{o.paymentStatus === "paid" ? "Paid" : cap(o.paymentStatus)}</span>
                    </div>
                    <span className={styles.itemPrice}>₹{o.total}</span>
                    <span className={styles.chev} aria-hidden>
                      ›
                    </span>
                  </summary>

                  <div className={styles.itemBody}>
                    <div className={styles.tableWrap}>
                      <table className={styles.table}>
                        <tbody>
                          {lines(o).map((l) => (
                            <tr key={l.key}>
                              <td>
                                {l.qty} × {l.name}
                              </td>
                            </tr>
                          ))}
                          <tr>
                            <td className="subtle">
                              Subtotal ₹{o.subtotal} · GST ₹{o.tax}
                              {o.deliveryCharge > 0 && ` · Delivery ₹${o.deliveryCharge}`} · <strong>Total ₹{o.total}</strong>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <p style={{ margin: "12px 0" }}>
                      <a href={`tel:${o.phone.replace(/[^\d+]/g, "")}`} className="accent">
                        {o.phone}
                      </a>
                      {o.payment && <> · {PAYMENTS.find((p) => p.id === o.payment)?.label ?? cap(o.payment)}</>}
                      {address && <span className="subtle"> · {address}</span>}
                      {d.car && <span className="subtle"> · {d.car}</span>}
                      {d.time && <span className="subtle"> · {d.time}</span>}
                      {d.note && <span className="subtle"> · Note: {d.note}</span>}
                    </p>

                    <ActionForm action={updateOrderAction} submitLabel="Save order">
                      <input type="hidden" name="id" value={o.id} />
                      <label className={styles.field}>
                        Status
                        <select name="status" defaultValue={o.status}>
                          {ORDER_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {cap(s)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={styles.field}>
                        Tracking link (optional)
                        <input name="trackingUrl" type="url" maxLength={300} defaultValue={o.trackingUrl ?? ""} placeholder="https://…" />
                      </label>
                      {o.paymentStatus !== "paid" && (
                        <div className={styles.checks}>
                          <label className={styles.check}>
                            <input type="checkbox" name="paid" /> Mark as paid
                          </label>
                        </div>
                      )}
                    </ActionForm>
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
