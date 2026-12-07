import { NextResponse } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth";
import { db } from "@/lib/db";
import { isEventType } from "@/lib/events";

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse/i;
const str = (v: unknown, max = 120) => (typeof v === "string" && v ? v.slice(0, max) : null);

// Light per-visitor throttle so one tab can't flood the table.
const recent = new Map<string, number[]>();
function throttled(key: string) {
  const now = Date.now();
  const hits = (recent.get(key) ?? []).filter((t) => now - t < 60_000);
  hits.push(now);
  recent.set(key, hits);
  if (recent.size > 5000) recent.clear();
  return hits.length > 120;
}

export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") ?? "";
  if (BOT.test(ua)) return new NextResponse(null, { status: 204 });

  // Don't count the restaurant's own admin browsing.
  const cookie = req.headers.get("cookie")?.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`))?.[1];
  if (await verifySession(cookie ? decodeURIComponent(cookie) : undefined)) return new NextResponse(null, { status: 204 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const visitor = str(body.visitor, 64);
  const session = str(body.session, 64);
  if (!isEventType(body.type) || !visitor || !session) return new NextResponse(null, { status: 400 });
  if (throttled(visitor)) return new NextResponse(null, { status: 429 });

  const utm = (typeof body.utm === "object" && body.utm) || {};
  const u = utm as Record<string, unknown>;
  const value = Number.isFinite(body.value) ? Math.round(body.value as number) : null;
  const device = /mobi|android|iphone/i.test(ua) ? "mobile" : /ipad|tablet/i.test(ua) ? "tablet" : "desktop";

  db()
    .prepare(
      `INSERT INTO events (ts, type, path, target, value, visitor, session, referrer, utm_source, utm_medium, utm_campaign, device)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      new Date().toISOString(),
      body.type,
      str(body.path, 200),
      str(body.target),
      value,
      visitor,
      session,
      str(body.referrer),
      str(u.source, 80)?.toLowerCase() ?? null,
      str(u.medium, 80)?.toLowerCase() ?? null,
      str(u.campaign, 80) ?? null,
      device,
    );
  return new NextResponse(null, { status: 204 });
}
