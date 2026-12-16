import type { Metadata } from "next";
import Link from "next/link";
import { getAnalytics, RANGES, type RangeDays } from "@/lib/analytics";
import styles from "../admin.module.css";
import { DailyChart } from "./DailyChart";
import d from "./dashboard.module.css";

export const metadata: Metadata = { title: "Analytics" };

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const pct = (n: number) => `${(n * 100).toFixed(n > 0 && n < 0.1 ? 1 : 0)}%`;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const r = Number((await searchParams).range);
  const days: RangeDays = (RANGES as readonly number[]).includes(r) ? (r as RangeDays) : 30;
  const a = await getAnalytics(days);
  const { current: c, previous: p } = a;

  const tiles = [
    { label: "Visitors", value: c.visitors.toLocaleString("en-IN"), now: c.visitors, before: p.visitors },
    { label: "Page views", value: c.pageViews.toLocaleString("en-IN"), now: c.pageViews, before: p.pageViews },
    { label: "Orders", value: c.orders.toLocaleString("en-IN"), now: c.orders, before: p.orders },
    { label: "Order value", value: inr(c.revenue), now: c.revenue, before: p.revenue },
    { label: "Visits that ordered", value: pct(c.conversion), now: c.conversion, before: p.conversion },
  ];
  const funnelTop = Math.max(1, a.funnel[0].value);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.h1}>Analytics</h1>
          <p className={styles.lede}>How people find and use the website. Anonymous, first-party data; your own admin visits aren&apos;t counted.</p>
        </div>
        <nav className={d.range} aria-label="Date range">
          {RANGES.map((n) => (
            <Link key={n} href={`/admin?range=${n}`} aria-current={n === days ? "page" : undefined}>
              Last {n} days
            </Link>
          ))}
        </nav>
      </div>

      <section className={d.tiles} aria-label="Totals">
        {tiles.map((t) => (
          <div key={t.label} className={d.tile}>
            <span className={d.tileLabel}>{t.label}</span>
            <span className={d.tileValue}>{t.value}</span>
            <Delta now={t.now} before={t.before} days={days} />
          </div>
        ))}
      </section>

      <section className={d.twoCol}>
        <div className={styles.panel}>
          <DailyChart title="Visitors per day" unit="visitors" data={a.daily.map((x) => ({ day: x.day, value: x.visitors }))} />
        </div>
        <div className={styles.panel}>
          <DailyChart title="Orders per day" unit="orders" data={a.daily.map((x) => ({ day: x.day, value: x.orders }))} />
        </div>
      </section>

      <section className={d.twoCol}>
        <div className={styles.panel}>
          <h2 className={styles.h2}>Ordering funnel</h2>
          <p className={styles.panelNote}>Visits that reached each step. The biggest drop shows where people give up.</p>
          <BarList
            rows={a.funnel.map((s, i) => ({
              label: s.label,
              value: s.value,
              note: i === 0 ? "" : `${pct(s.value / funnelTop)} of visits`,
            }))}
            max={funnelTop}
          />
        </div>
        <div className={styles.panel}>
          <h2 className={styles.h2}>Where visitors come from</h2>
          <p className={styles.panelNote}>By visit. Tag your links with UTM codes to see campaigns here (see below).</p>
          <BarList rows={a.sources.map((s) => ({ label: s.label, value: s.value, note: s.orders ? `${s.orders} ordered` : "" }))} empty="No visits yet." />
        </div>
      </section>

      <section className={d.twoCol}>
        <div className={styles.panel}>
          <h2 className={styles.h2}>Most-added dishes</h2>
          <BarList rows={a.dishes} empty="No dishes added yet." />
        </div>
        <div className={styles.panel}>
          <h2 className={styles.h2}>Offer banners</h2>
          <p className={styles.panelNote}>Times each slide was seen, and how often its button was clicked.</p>
          {a.bannerStats.length === 0 ? (
            <p className="subtle" style={{ margin: 0 }}>No banner activity yet.</p>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Offer</th>
                  <th className={styles.num}>Seen</th>
                  <th className={styles.num}>Clicks</th>
                  <th className={styles.num}>Click rate</th>
                </tr>
              </thead>
              <tbody>
                {a.bannerStats.map((b) => (
                  <tr key={b.title}>
                    <td>{b.title}</td>
                    <td className={styles.num}>{b.views}</td>
                    <td className={styles.num}>{b.clicks}</td>
                    <td className={styles.num}>{b.views ? pct(b.clicks / b.views) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className={d.twoCol}>
        <div className={styles.panel}>
          <h2 className={styles.h2}>Button & link clicks</h2>
          {a.interactions.length === 0 ? (
            <p className="subtle" style={{ margin: 0 }}>No clicks yet.</p>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>What</th>
                  <th>Where / which</th>
                  <th className={styles.num}>Clicks</th>
                </tr>
              </thead>
              <tbody>
                {a.interactions.map((x) => (
                  <tr key={x.label + x.detail}>
                    <td>{x.label}</td>
                    <td className="subtle">{x.detail}</td>
                    <td className={styles.num}>{x.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className={styles.panel}>
          <h2 className={styles.h2}>Devices</h2>
          <BarList rows={a.devices} empty="No visits yet." />
          <h2 className={styles.h2} style={{ marginTop: 8 }}>
            Top pages
          </h2>
          <BarList rows={a.pages} empty="No page views yet." />
        </div>
      </section>

      <section className={styles.panel}>
        <h2 className={styles.h2}>Campaigns</h2>
        {a.campaigns.length > 0 && (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Source</th>
                <th>Medium</th>
                <th className={styles.num}>Visits</th>
                <th className={styles.num}>Orders</th>
              </tr>
            </thead>
            <tbody>
              {a.campaigns.map((x) => (
                <tr key={x.campaign}>
                  <td style={{ fontWeight: 700 }}>{x.campaign}</td>
                  <td>{x.source}</td>
                  <td>{x.medium}</td>
                  <td className={styles.num}>{x.visits}</td>
                  <td className={styles.num}>{x.orders}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className={styles.panelNote} style={{ lineHeight: 1.6 }}>
          To track a promotion, add UTM tags to the link you share. For example, for an Instagram story:
          <br />
          <code className={d.code}>https://your-site/?utm_source=instagram&amp;utm_medium=story&amp;utm_campaign=friday-kothu</code>
          <br />
          Visits and orders from that link will then appear here under <strong>friday-kothu</strong>.
        </p>
      </section>
    </>
  );
}

function Delta({ now, before, days }: { now: number; before: number; days: number }) {
  if (!before) return <span className={d.delta}>No data for previous {days} days</span>;
  const change = (now - before) / before;
  const up = change >= 0;
  return (
    <span className={d.delta}>
      <span className={up ? d.up : d.down}>
        {up ? "▲" : "▼"} {Math.abs(change * 100).toFixed(0)}%
      </span>{" "}
      vs previous {days} days
    </span>
  );
}

function BarList({ rows, max, empty = "No data yet." }: { rows: { label: string; value: number; note?: string }[]; max?: number; empty?: string }) {
  if (rows.length === 0 || rows.every((r) => r.value === 0)) return <p className="subtle" style={{ margin: 0 }}>{empty}</p>;
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className={d.barList}>
      {rows.map((r) => (
        <li key={r.label}>
          <div className={d.barHead}>
            <span>{r.label}</span>
            <span className={d.barValue}>
              {r.note && <span className="subtle">{r.note} · </span>}
              <strong>{r.value.toLocaleString("en-IN")}</strong>
            </span>
          </div>
          <div className={d.track}>
            <div className={d.fill} style={{ width: `${Math.max(r.value > 0 ? 1.5 : 0, (r.value / top) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
