import "server-only";
import { db } from "./db";
import { EVENT_TYPES, type EventType } from "./events";
import { getBanners, istDate } from "./repo";

const IST = "'+330 minutes'";

export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];

type Row = Record<string, unknown>;
const all = (sql: string, ...p: (string | number)[]) => db().prepare(sql).all(...p) as Row[];
const one = (sql: string, ...p: (string | number)[]) => db().prepare(sql).get(...p) as Row;

/** UTC ISO timestamp for the start of the IST day `daysAgo` days before today. */
function istDayStart(daysAgo: number) {
  const today = istDate(new Date());
  const startIst = new Date(`${today}T00:00:00+05:30`).getTime() - daysAgo * 86400_000;
  return new Date(startIst).toISOString();
}

function kpis(from: string, to: string) {
  const e = one(
    `SELECT COUNT(DISTINCT visitor) AS visitors, COUNT(DISTINCT session) AS sessions,
            SUM(type = 'page_view') AS pageViews
       FROM events WHERE ts >= ? AND ts < ?`,
    from,
    to,
  );
  const o = one(`SELECT COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue FROM orders WHERE created_at >= ? AND created_at < ?`, from, to);
  const converted = one(
    `SELECT COUNT(DISTINCT session) AS n FROM events WHERE type = 'order_placed' AND ts >= ? AND ts < ?`,
    from,
    to,
  );
  const sessions = Number(e.sessions ?? 0);
  return {
    visitors: Number(e.visitors ?? 0),
    sessions,
    pageViews: Number(e.pageViews ?? 0),
    orders: Number(o.orders ?? 0),
    revenue: Number(o.revenue ?? 0),
    conversion: sessions ? Number(converted.n ?? 0) / sessions : 0,
  };
}

export function getAnalytics(days: RangeDays) {
  const from = istDayStart(days - 1);
  const to = new Date(Date.now() + 60_000).toISOString();
  const prevFrom = istDayStart(2 * days - 1);

  const current = kpis(from, to);
  const previous = kpis(prevFrom, from);

  // Daily series, with zero-filled days.
  const visitorsByDay = new Map(
    all(
      `SELECT date(ts, ${IST}) AS day, COUNT(DISTINCT visitor) AS n FROM events WHERE ts >= ? GROUP BY day`,
      from,
    ).map((r) => [r.day as string, Number(r.n)]),
  );
  const ordersByDay = new Map(
    all(
      `SELECT date(created_at, ${IST}) AS day, COUNT(*) AS n, SUM(total) AS revenue FROM orders WHERE created_at >= ? GROUP BY day`,
      from,
    ).map((r) => [r.day as string, { n: Number(r.n), revenue: Number(r.revenue) }]),
  );
  const daily = Array.from({ length: days }, (_, i) => {
    const day = istDate(new Date(new Date(from).getTime() + (i * 86400_000 + 3600_000)));
    return { day, visitors: visitorsByDay.get(day) ?? 0, orders: ordersByDay.get(day)?.n ?? 0, revenue: ordersByDay.get(day)?.revenue ?? 0 };
  });

  // Funnel, counted in visits (sessions).
  const f = one(
    `SELECT
       COUNT(DISTINCT session) AS visits,
       COUNT(DISTINCT CASE WHEN type = 'page_view' AND path = '/order' THEN session END) AS menu,
       COUNT(DISTINCT CASE WHEN type = 'add_to_cart' THEN session END) AS added,
       COUNT(DISTINCT CASE WHEN type = 'checkout_start' OR (type = 'page_view' AND path = '/checkout') THEN session END) AS checkout,
       COUNT(DISTINCT CASE WHEN type = 'order_placed' THEN session END) AS ordered
     FROM events WHERE ts >= ?`,
    from,
  );
  const funnel = [
    { label: "Visited the site", value: Number(f.visits ?? 0) },
    { label: "Opened the Order page", value: Number(f.menu ?? 0) },
    { label: "Added a dish", value: Number(f.added ?? 0) },
    { label: "Reached checkout", value: Number(f.checkout ?? 0) },
    { label: "Placed an order", value: Number(f.ordered ?? 0) },
  ];

  // Where visits came from: UTM source if tagged, else the referring site, else Direct.
  const sourceRows = all(
    `SELECT src, COUNT(*) AS visits, SUM(ordered) AS orders FROM (
       SELECT session,
              COALESCE(MAX(utm_source), MAX(referrer), 'direct') AS src,
              MAX(type = 'order_placed') AS ordered
         FROM events WHERE ts >= ? GROUP BY session)
     GROUP BY src ORDER BY visits DESC LIMIT 12`,
    from,
  );
  const sources = sourceRows.map((r) => ({ label: prettySource(r.src as string), value: Number(r.visits), orders: Number(r.orders ?? 0) }));

  const campaigns = all(
    `SELECT utm_campaign AS c, MAX(utm_source) AS s, MAX(utm_medium) AS m, COUNT(DISTINCT session) AS visits,
            COUNT(DISTINCT CASE WHEN type = 'order_placed' THEN session END) AS orders
       FROM events WHERE ts >= ? AND utm_campaign IS NOT NULL
      GROUP BY utm_campaign ORDER BY visits DESC LIMIT 20`,
    from,
  ).map((r) => ({
    campaign: r.c as string,
    source: (r.s as string) ?? "",
    medium: (r.m as string) ?? "",
    visits: Number(r.visits),
    orders: Number(r.orders),
  }));

  const dishes = all(
    `SELECT target, COUNT(*) AS n FROM events WHERE type = 'add_to_cart' AND ts >= ? AND target IS NOT NULL
      GROUP BY target ORDER BY n DESC LIMIT 10`,
    from,
  ).map((r) => ({ label: r.target as string, value: Number(r.n) }));

  const clickTypes: EventType[] = ["cta_order", "delivery_app", "directions", "call", "social", "banner_click"];
  const clicks = all(
    `SELECT type, target, COUNT(*) AS n FROM events
      WHERE ts >= ? AND type IN (${clickTypes.map(() => "?").join(",")})
      GROUP BY type, target ORDER BY n DESC`,
    from,
    ...clickTypes,
  );
  const bannerTitles = new Map(getBanners().map((b) => [String(b.id), b.title]));
  const interactions = clicks.map((r) => ({
    label: EVENT_TYPES[r.type as EventType],
    detail: r.type === "banner_click" ? bannerTitles.get(r.target as string) ?? `Banner #${r.target}` : ((r.target as string) ?? ""),
    value: Number(r.n),
  }));

  const bannerStats = all(
    `SELECT target, SUM(type = 'banner_view') AS views, SUM(type = 'banner_click') AS clicks
       FROM events WHERE ts >= ? AND type IN ('banner_view','banner_click') GROUP BY target ORDER BY views DESC`,
    from,
  ).map((r) => ({
    title: bannerTitles.get(r.target as string) ?? `Banner #${r.target} (deleted)`,
    views: Number(r.views),
    clicks: Number(r.clicks),
  }));

  const devices = all(
    `SELECT device, COUNT(DISTINCT session) AS n FROM events WHERE ts >= ? GROUP BY device ORDER BY n DESC`,
    from,
  ).map((r) => ({ label: cap((r.device as string) ?? "unknown"), value: Number(r.n) }));

  const pages = all(
    `SELECT path, COUNT(*) AS n FROM events WHERE type = 'page_view' AND ts >= ? GROUP BY path ORDER BY n DESC LIMIT 8`,
    from,
  ).map((r) => ({ label: (r.path as string) || "/", value: Number(r.n) }));

  return { days, current, previous, daily, funnel, sources, campaigns, dishes, interactions, bannerStats, devices, pages };
}

export type AnalyticsData = ReturnType<typeof getAnalytics>;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function prettySource(src: string) {
  const s = src.toLowerCase();
  if (s === "direct") return "Direct / typed URL";
  if (s.includes("google")) return "Google";
  if (s.includes("instagram")) return "Instagram";
  if (s.includes("facebook") || s === "fb" || s.includes("fb.")) return "Facebook";
  if (s.includes("whatsapp") || s === "wa") return "WhatsApp";
  if (s.includes("bing")) return "Bing";
  if (s.includes("t.co") || s.includes("twitter") || s === "x") return "X / Twitter";
  if (s.includes("youtube")) return "YouTube";
  return src;
}
