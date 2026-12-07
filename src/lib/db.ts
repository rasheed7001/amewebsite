import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/** Where the database and uploaded images live. Override with DATA_DIR. */
export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || path.join(process.cwd(), "data"));
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS categories (
  id    TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  sort  INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS dishes (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  category    TEXT REFERENCES categories(id) ON DELETE SET NULL,
  diet        TEXT NOT NULL CHECK (diet IN ('veg','egg','non')),
  price       INTEGER,
  description TEXT NOT NULL DEFAULT '',
  image       TEXT,
  available   INTEGER NOT NULL DEFAULT 1,
  featured    INTEGER NOT NULL DEFAULT 0,
  sort        INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS banners (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  title     TEXT NOT NULL,
  subtitle  TEXT NOT NULL DEFAULT '',
  image     TEXT,
  cta_label TEXT NOT NULL DEFAULT '',
  cta_href  TEXT NOT NULL DEFAULT '',
  active    INTEGER NOT NULL DEFAULT 1,
  starts_on TEXT,
  ends_on   TEXT,
  sort      INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS orders (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  number     TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  name       TEXT NOT NULL,
  phone      TEXT NOT NULL,
  mode       TEXT NOT NULL,
  payment    TEXT NOT NULL,
  total      INTEGER NOT NULL,
  details    TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  ts           TEXT NOT NULL,
  type         TEXT NOT NULL,
  path         TEXT,
  target       TEXT,
  value        INTEGER,
  visitor      TEXT NOT NULL,
  session      TEXT NOT NULL,
  referrer     TEXT,
  utm_source   TEXT,
  utm_medium   TEXT,
  utm_campaign TEXT,
  device       TEXT
);
CREATE INDEX IF NOT EXISTS events_ts ON events(ts);
CREATE INDEX IF NOT EXISTS events_type_ts ON events(type, ts);
CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at);
`;

const SEED_CATEGORIES = [
  ["kothu", "Kothu Paratha", 1],
  ["paratha", "Parathas", 2],
  ["rice", "Rice & Curries", 3],
] as const;

// Prices from the restaurant's public Justdial listing (see design doc).
const SEED_DISHES = [
  ["mutton-kothu", "Mutton Kothu Paratha", "kothu", "non", 210, 1, 1],
  ["chicken-kothu", "Chicken Kothu Paratha", "kothu", "non", 195, 1, 2],
  ["egg-kothu", "Egg Kothu Paratha", "kothu", "egg", 175, 1, 3],
  ["veg-kothu", "Vegetable Kothu Paratha", "kothu", "veg", 160, 0, 4],
  ["egg-paratha", "Egg Paratha", "paratha", "egg", 150, 0, 5],
  ["bun-paratha", "Bun Paratha", "paratha", "veg", 70, 0, 6],
  ["plain-biryani", "Plain Biryani", "rice", "veg", 155, 0, 7],
  ["veg-korma", "Vegetable Korma", "rice", "veg", 150, 0, 8],
  // TODO confirm: design shows veg, Justdial lists it as non-veg.
  ["poondu-kozhambu", "Poondu Kozhambu", "rice", "veg", 150, 0, 9],
  // Price unknown, so it shows on the homepage but can't be ordered yet.
  ["keema-dosa", "Keema Dosa", null, "non", null, 1, 10],
] as const;

const SEED_BANNERS = [
  ["Open till 2 AM, every night", "Hot kothu parathas long after the city shuts its kitchens.", "Order online", "/order", 1],
  ["Served to your car", "Park outside on TTK Road and we bring your order to you.", "Start your order", "/order", 2],
] as const;

function open() {
  // Hosts like Hostinger replace the app folder on every deploy, so in production the
  // database and uploads must live elsewhere. Refuse to run rather than silently lose data.
  if (process.env.NODE_ENV === "production" && !process.env.DATA_DIR) {
    throw new Error(
      "DATA_DIR is not set. Point it at a folder outside the app (e.g. /home/<user>/ame-data) so orders, menu changes and uploads survive redeploys.",
    );
  }
  mkdirSync(UPLOAD_DIR, { recursive: true });
  const db = new DatabaseSync(path.join(/*turbopackIgnore: true*/ DATA_DIR, "app.db"));
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);

  const empty = (db.prepare("SELECT COUNT(*) AS n FROM categories").get() as { n: number }).n === 0;
  if (empty) {
    db.exec("BEGIN");
    const c = db.prepare("INSERT INTO categories (id, label, sort) VALUES (?, ?, ?)");
    for (const row of SEED_CATEGORIES) c.run(...row);
    const d = db.prepare(
      "INSERT INTO dishes (id, name, category, diet, price, featured, sort, description) VALUES (?, ?, ?, ?, ?, ?, ?, '')",
    );
    for (const row of SEED_DISHES) d.run(...row);
    const b = db.prepare("INSERT INTO banners (title, subtitle, cta_label, cta_href, sort) VALUES (?, ?, ?, ?, ?)");
    for (const row of SEED_BANNERS) b.run(...row);
    db.exec("COMMIT");
  }
  return db;
}

// One connection per server process (kept across hot reloads in dev).
const g = globalThis as unknown as { __ameDb?: DatabaseSync };
export function db(): DatabaseSync {
  return (g.__ameDb ??= open());
}
