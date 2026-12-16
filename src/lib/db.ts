import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { CARRY_OVER, FEATURED, MENU, slugify } from "./menuData";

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

const SEED_BANNERS = [
  ["Open till 2 AM, every night", "Hot kothu parottas and dosas long after the city shuts its kitchens.", "Order online", "/order", 1],
  ["Served to your car", "Park outside on TTK Road and we bring your order to you.", "Start your order", "/order", 2],
] as const;

/**
 * Bump when MENU in menuData.ts should replace the menu in existing databases.
 * Stored in SQLite's user_version. v2 = the restaurant's printed menu (Dec 2026).
 */
const MENU_VERSION = 2;

/** Writes MENU into empty categories/dishes tables, keeping carried-over photos/descriptions. */
function installMenu(db: DatabaseSync, carry: Map<string, { image: string | null; description: string }>) {
  const cat = db.prepare("INSERT INTO categories (id, label, sort) VALUES (?, ?, ?)");
  const dish = db.prepare(
    "INSERT INTO dishes (id, name, category, diet, price, description, image, available, featured, sort) VALUES (?,?,?,?,?,?,?,1,?,?)",
  );
  const used = new Set<string>();
  const uniqueId = (name: string) => {
    let id = slugify(name);
    for (let i = 2; used.has(id); i++) id = `${slugify(name)}-${i}`;
    used.add(id);
    return id;
  };
  MENU.forEach((c, ci) => {
    const catId = slugify(c.label);
    cat.run(catId, c.label, ci + 1);
    c.dishes.forEach(([name, diet, price, description = ""], di) => {
      const kept = carry.get(name);
      dish.run(
        uniqueId(name),
        name,
        catId,
        diet,
        price,
        kept?.description || description,
        kept?.image ?? null,
        FEATURED.includes(name) ? 1 : 0,
        (ci + 1) * 100 + di,
      );
    });
  });
}

/** Seeds a new database, or swaps an older database's menu for the current MENU once. */
function migrateMenu(db: DatabaseSync) {
  const version = () => (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
  if (version() >= MENU_VERSION) return;

  db.exec("BEGIN IMMEDIATE"); // one process at a time
  try {
    if (version() >= MENU_VERSION) {
      db.exec("ROLLBACK");
      return;
    }
    const fresh = (db.prepare("SELECT COUNT(*) AS n FROM categories").get() as { n: number }).n === 0;
    const carry = new Map<string, { image: string | null; description: string }>();
    if (fresh) {
      const b = db.prepare("INSERT INTO banners (title, subtitle, cta_label, cta_href, sort) VALUES (?, ?, ?, ?, ?)");
      if ((db.prepare("SELECT COUNT(*) AS n FROM banners").get() as { n: number }).n === 0)
        for (const row of SEED_BANNERS) b.run(...row);
    } else {
      // Keep photos/descriptions added to dishes that continue under a new name.
      const old = db.prepare("SELECT id, image, description FROM dishes").all() as {
        id: string;
        image: string | null;
        description: string;
      }[];
      for (const d of old) {
        const to = CARRY_OVER[d.id];
        if (to && (d.image || d.description)) carry.set(to, { image: d.image, description: d.description });
      }
      db.exec("DELETE FROM dishes; DELETE FROM categories;");
    }
    installMenu(db, carry);
    db.exec(`PRAGMA user_version = ${MENU_VERSION}`);
    db.exec("COMMIT");
    if (!fresh) console.log(`[db] Menu updated to version ${MENU_VERSION} (${carry.size} photos/descriptions carried over).`);
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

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

  migrateMenu(db);
  return db;
}

// One connection per server process (kept across hot reloads in dev).
const g = globalThis as unknown as { __ameDb?: DatabaseSync };
export function db(): DatabaseSync {
  return (g.__ameDb ??= open());
}
