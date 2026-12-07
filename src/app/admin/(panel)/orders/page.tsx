import type { Metadata } from "next";
import { MODES, PAYMENTS, type OrderLine } from "@/lib/order";
import { getRecentOrders } from "@/lib/repo";
import styles from "../../admin.module.css";

export const metadata: Metadata = { title: "Orders" };

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function OrdersAdminPage() {
  const orders = getRecentOrders(200);
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.h1}>Orders</h1>
          <p className={styles.lede}>The latest 200 orders placed on the website. Reload the page to see new ones.</p>
        </div>
      </div>
      <section className={styles.panel}>
        {orders.length === 0 ? (
          <p className="subtle" style={{ margin: 0 }}>
            No orders yet.
          </p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Placed</th>
                  <th>Customer</th>
                  <th>How</th>
                  <th>Items</th>
                  <th className={styles.num}>Total</th>
                  <th>Pay</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => {
                  const d = o.details as { lines?: OrderLine[]; address?: string; car?: string; time?: string; note?: string };
                  return (
                    <tr key={o.number}>
                      <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{o.number}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{fmtTime(o.createdAt)}</td>
                      <td>
                        {o.name}
                        <br />
                        <a href={`tel:${o.phone.replace(/[^\d+]/g, "")}`} className="accent">
                          {o.phone}
                        </a>
                      </td>
                      <td>
                        {MODES.find((m) => m.id === o.mode)?.label ?? o.mode}
                        {d.address && <div className="subtle">{d.address}</div>}
                        {d.car && <div className="subtle">{d.car}</div>}
                        {d.time && <div className="subtle">{d.time}</div>}
                      </td>
                      <td>
                        {d.lines?.map((l) => (
                          <div key={l.id}>
                            {l.qty} × {l.name}
                          </div>
                        ))}
                        {d.note && <div className="subtle">Note: {d.note}</div>}
                      </td>
                      <td className={styles.num} style={{ fontWeight: 700 }}>
                        ₹{o.total}
                      </td>
                      <td>{PAYMENTS.find((p) => p.id === o.payment)?.label ?? o.payment}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
