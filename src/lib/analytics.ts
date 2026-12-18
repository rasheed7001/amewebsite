import "server-only";
import { EVENT_TYPES, type EventType } from "./events";
import { getBanners } from "./repo";
import { BUSINESS_ID, must, sb } from "./supabase";

export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];

interface Kpis {
  visitors: number;
  sessions: number;
  pageViews: number;
  converted: number;
  orders: number;
  revenue: number;
}

interface Report {
  current: Kpis;
  previous: Kpis;
  daily: { day: string; visitors: number; orders: number; revenue: number }[];
  funnel: { visits: number; menu: number; added: number; checkout: number; ordered: number };
  sources: { src: string; visits: number; orders: number }[];
  campaigns: { campaign: string; source: string | null; medium: string | null; visits: number; orders: number }[];
  dishes: { label: string; value: number }[];
  clicks: { type: string; target: string | null; n: number }[];
  banners: { target: string | null; views: number; clicks: number }[];
  devices: { label: string; value: number }[];
  pages: { label: string; value: number }[];
  bySource: { label: string; orders: number; revenue: number }[];
}

const kpis = (k: Kpis) => ({
  visitors: Number(k.visitors),
  sessions: Number(k.sessions),
  pageViews: Number(k.pageViews),
  orders: Number(k.orders),
  revenue: Number(k.revenue),
  conversion: Number(k.sessions) ? Number(k.converted) / Number(k.sessions) : 0,
});

/** Everything the admin Analytics page shows, computed in Postgres (see analytics_report). */
export async function getAnalytics(days: RangeDays) {
  const [r, banners] = await Promise.all([
    sb().rpc("analytics_report", { p_business: BUSINESS_ID(), p_days: days }).then((res) => must(res, "Loading analytics") as Report),
    getBanners(),
  ]);
  const bannerTitles = new Map(banners.map((b) => [String(b.id), b.title]));

  return {
    days,
    current: kpis(r.current),
    previous: kpis(r.previous),
    daily: r.daily,
    funnel: [
      { label: "Visited the site", value: r.funnel.visits },
      { label: "Opened the Order page", value: r.funnel.menu },
      { label: "Added a dish", value: r.funnel.added },
      { label: "Reached checkout", value: r.funnel.checkout },
      { label: "Placed an order", value: r.funnel.ordered },
    ],
    sources: r.sources.map((s) => ({ label: prettySource(s.src), value: s.visits, orders: s.orders })),
    campaigns: r.campaigns.map((c) => ({ ...c, source: c.source ?? "", medium: c.medium ?? "" })),
    dishes: r.dishes,
    interactions: r.clicks.map((c) => ({
      label: EVENT_TYPES[c.type as EventType] ?? c.type,
      detail: c.type === "banner_click" ? bannerTitles.get(c.target ?? "") ?? `Banner #${c.target}` : (c.target ?? ""),
      value: c.n,
    })),
    bannerStats: r.banners.map((b) => ({
      title: bannerTitles.get(b.target ?? "") ?? `Banner #${b.target} (deleted)`,
      views: b.views,
      clicks: b.clicks,
    })),
    devices: r.devices.map((d) => ({ label: d.label.charAt(0).toUpperCase() + d.label.slice(1), value: d.value })),
    pages: r.pages,
    bySource: r.bySource.map((s) => ({
      label: s.label === "whatsapp" ? "WhatsApp chat" : s.label === "web_whatsapp" ? "WhatsApp mini shop" : "Website",
      value: s.orders,
      note: `₹${Number(s.revenue).toLocaleString("en-IN")}`,
    })),
  };
}

export type AnalyticsData = Awaited<ReturnType<typeof getAnalytics>>;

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
