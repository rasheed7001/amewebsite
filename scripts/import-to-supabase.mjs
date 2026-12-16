#!/usr/bin/env node
/**
 * One-time move of the old SQLite data into Supabase, or a fresh seed of the menu.
 *
 *   Import the live data (download app.db and uploads/ from Hostinger first):
 *     node --env-file=.env.local scripts/import-to-supabase.mjs --db ./ame-data/app.db --uploads ./ame-data/uploads
 *
 *   No old data? Seed the printed menu and two starter banners instead:
 *     node --env-file=.env.local scripts/import-to-supabase.mjs --seed
 *
 * Options:  --business <id>  (default BUSINESS_ID or "ame")   --dry-run   --force
 *
 * Menu rows are upserted, so a rerun is safe. Banners, orders and events are
 * only copied when that business has none yet (pass --force to copy anyway).
 * Images under /media/... are uploaded to the "media" Storage bucket and their
 * URLs rewritten. Needs Node 22.18+ (it reads src/lib/menuData.ts directly).
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";

const { values: args } = parseArgs({
  options: {
    db: { type: "string" },
    uploads: { type: "string" },
    seed: { type: "boolean", default: false },
    business: { type: "string" },
    "dry-run": { type: "boolean", default: false },
    force: { type: "boolean", default: false },
  },
});

const BUSINESS = args.business || process.env.BUSINESS_ID || "ame";
const DRY = args["dry-run"];
if (!args.db && !args.seed) {
  console.error("Pass --db <path to app.db> [--uploads <dir>], or --seed.");
  process.exit(1);
}
if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (run with --env-file=.env.local).");
  process.exit(1);
}
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};
const log = (...a) => console.log(DRY ? "[dry-run]" : "", ...a);
const chunks = (arr, n = 500) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

async function insertAll(table, rows) {
  if (DRY || !rows.length) return;
  for (const part of chunks(rows)) must(await sb.from(table).insert(part), `Inserting ${table}`);
}
async function upsertAll(table, rows, onConflict) {
  if (DRY || !rows.length) return;
  for (const part of chunks(rows)) must(await sb.from(table).upsert(part, { onConflict }), `Upserting ${table}`);
}
async function isEmpty(table) {
  const res = await sb.from(table).select("id", { count: "exact", head: true }).eq("business_id", BUSINESS);
  if (res.error) throw new Error(`Counting ${table}: ${res.error.message}`);
  return (res.count ?? 0) === 0;
}

/* ---------- Images ---------- */

const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
const uploaded = new Map();
async function moveImage(url) {
  if (!url || !url.startsWith("/media/")) return url ?? null;
  if (uploaded.has(url)) return uploaded.get(url);
  const file = path.basename(url);
  const type = MIME[path.extname(file).toLowerCase()];
  if (!args.uploads || !type) {
    console.warn(`  ! skipped image ${url} (${args.uploads ? "unknown type" : "no --uploads folder"})`);
    uploaded.set(url, null);
    return null;
  }
  let bytes;
  try {
    bytes = await readFile(path.join(args.uploads, file));
  } catch {
    console.warn(`  ! image file missing: ${file}`);
    uploaded.set(url, null);
    return null;
  }
  const key = `${BUSINESS}/import-${file}`;
  if (!DRY) must(await sb.storage.from("media").upload(key, bytes, { contentType: type, upsert: true }), `Uploading ${file}`);
  const publicUrl = sb.storage.from("media").getPublicUrl(key).data.publicUrl;
  uploaded.set(url, publicUrl);
  return publicUrl;
}

/* ---------- Sources ---------- */

async function fromSqlite(file) {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(path.resolve(file), { readOnly: true });
  const all = (sql) => db.prepare(sql).all().map((r) => ({ ...r }));
  const data = {
    categories: all("SELECT * FROM categories"),
    dishes: all("SELECT * FROM dishes"),
    banners: all("SELECT * FROM banners ORDER BY id"),
    orders: all("SELECT * FROM orders ORDER BY id"),
    events: all("SELECT * FROM events ORDER BY id"),
  };
  db.close();
  return data;
}

async function fromMenuData() {
  const { MENU, FEATURED, slugify } = await import("../src/lib/menuData.ts");
  const categories = [];
  const dishes = [];
  const used = new Set();
  MENU.forEach((c, ci) => {
    const catId = slugify(c.label);
    categories.push({ id: catId, label: c.label, sort: ci + 1 });
    c.dishes.forEach(([name, diet, price, description = ""], di) => {
      let id = slugify(name);
      for (let i = 2; used.has(id); i++) id = `${slugify(name)}-${i}`;
      used.add(id);
      dishes.push({
        id, name, category: catId, diet, price, description, image: null,
        available: 1, featured: FEATURED.includes(name) ? 1 : 0, sort: (ci + 1) * 100 + di,
      });
    });
  });
  const banners = [
    { title: "Open till 2 AM, every night", subtitle: "Hot kothu parottas and dosas long after the city shuts its kitchens.", cta_label: "Order online", cta_href: "/order", active: 1, sort: 1 },
    { title: "Served to your car", subtitle: "Park outside on TTK Road and we bring your order to you.", cta_label: "Start your order", cta_href: "/order", active: 1, sort: 2 },
  ];
  return { categories, dishes, banners, orders: [], events: [] };
}

/* ---------- Copy ---------- */

const src = args.seed ? await fromMenuData() : await fromSqlite(args.db);
log(`Business "${BUSINESS}": ${src.categories.length} categories, ${src.dishes.length} dishes, ${src.banners.length} banners, ${src.orders.length} orders, ${src.events.length} events.`);

// Menu (upsert: safe to rerun)
await upsertAll("categories", src.categories.map((c) => ({ business_id: BUSINESS, id: c.id, label: c.label, sort: Number(c.sort) })), "business_id,id");
const catIds = new Set(src.categories.map((c) => c.id));
const dishes = [];
for (const d of src.dishes) {
  dishes.push({
    business_id: BUSINESS,
    id: d.id,
    name: d.name,
    category: d.category && catIds.has(d.category) ? d.category : null,
    diet: d.diet,
    price: d.price === null ? null : Number(d.price),
    description: d.description ?? "",
    image: await moveImage(d.image),
    available: Boolean(d.available),
    featured: Boolean(d.featured),
    sort: Number(d.sort),
    stock: null,
  });
}
await upsertAll("dishes", dishes, "business_id,id");
log(`Menu: ${src.categories.length} categories and ${dishes.length} dishes upserted (${dishes.filter((d) => d.image).length} with photos).`);

// Banners
if (src.banners.length && (args.force || (await isEmpty("banners")))) {
  const rows = [];
  for (const b of src.banners)
    rows.push({
      business_id: BUSINESS, title: b.title, subtitle: b.subtitle ?? "", image: await moveImage(b.image),
      cta_label: b.cta_label ?? "", cta_href: b.cta_href ?? "", active: Boolean(b.active),
      starts_on: b.starts_on || null, ends_on: b.ends_on || null, sort: Number(b.sort ?? 0),
    });
  await insertAll("banners", rows);
  log(`Banners: ${rows.length} copied.`);
} else log("Banners: skipped (already present, or none to copy).");

// Orders (+ their lines as order_items)
if (src.orders.length && (args.force || (await isEmpty("orders")))) {
  let n = 0;
  for (const o of src.orders) {
    let details = {};
    try { details = JSON.parse(o.details); } catch {}
    const { lines = [], subtotal, tax, address, total: _t, count: _c, ...rest } = details;
    const row = {
      business_id: BUSINESS, number: o.number, source: "website", status: "confirmed",
      name: o.name, phone: o.phone, mode: o.mode, payment: o.payment, payment_status: "unpaid",
      subtotal: Number(subtotal ?? o.total), tax: Number(tax ?? 0), delivery_charge: 0, total: Number(o.total),
      address: address || null, details: rest, created_at: o.created_at, updated_at: o.created_at,
    };
    if (DRY) { n++; continue; }
    const saved = must(await sb.from("orders").insert(row).select("id").single(), `Inserting order ${o.number}`);
    await insertAll("order_items", lines.map((l) => ({
      order_id: saved.id, dish_id: l.id, name: l.name, qty: Number(l.qty),
      unit_price: Math.round(Number(l.sum) / Number(l.qty)), line_total: Number(l.sum),
    })));
    n++;
  }
  log(`Orders: ${n} copied (marked "confirmed", payment "unpaid").`);
} else log("Orders: skipped (already present, or none to copy).");

// Events
if (src.events.length && (args.force || (await isEmpty("events")))) {
  await insertAll("events", src.events.map(({ id: _id, ...e }) => ({ ...e, business_id: BUSINESS, value: e.value === null ? null : Number(e.value) })));
  log(`Events: ${src.events.length} copied.`);
} else log("Events: skipped (already present, or none to copy).");

log("Done.");
