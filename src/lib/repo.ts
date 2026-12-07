import "server-only";
import { db } from "./db";
import { isOrderable, type Banner, type Category, type Diet, type Dish, type OrderableDish } from "./menu";

type Row = Record<string, unknown>;

const toDish = (r: Row): Dish => ({
  id: r.id as string,
  name: r.name as string,
  category: (r.category as string) ?? null,
  diet: r.diet as Diet,
  price: (r.price as number) ?? null,
  description: (r.description as string) ?? "",
  image: (r.image as string) ?? null,
  available: !!r.available,
  featured: !!r.featured,
  sort: Number(r.sort),
});

const toBanner = (r: Row): Banner => ({
  id: Number(r.id),
  title: r.title as string,
  subtitle: r.subtitle as string,
  image: (r.image as string) ?? null,
  ctaLabel: r.cta_label as string,
  ctaHref: r.cta_href as string,
  active: !!r.active,
  startsOn: (r.starts_on as string) ?? null,
  endsOn: (r.ends_on as string) ?? null,
  sort: Number(r.sort),
});

/* ---------- Menu ---------- */

export function getCategories(): Category[] {
  // node:sqlite rows have a null prototype; copy into plain objects so they can be passed to client components.
  return (db().prepare("SELECT id, label, sort FROM categories ORDER BY sort, label").all() as Row[]).map((r) => ({
    id: r.id as string,
    label: r.label as string,
    sort: Number(r.sort),
  }));
}

export function getDishes(): Dish[] {
  return (db().prepare("SELECT * FROM dishes ORDER BY sort, name").all() as Row[]).map(toDish);
}

export function getOrderableDishes(): OrderableDish[] {
  return getDishes().filter(isOrderable);
}

export function getFeaturedDishes(): Dish[] {
  return getDishes().filter((d) => d.featured && d.available);
}

export function saveDish(d: Omit<Dish, "sort"> & { sort?: number }, isNew: boolean) {
  const params = [
    d.name,
    d.category,
    d.diet,
    d.price,
    d.description,
    d.image,
    d.available ? 1 : 0,
    d.featured ? 1 : 0,
    d.sort ?? 0,
    d.id,
  ];
  if (isNew) {
    db()
      .prepare(
        "INSERT INTO dishes (name, category, diet, price, description, image, available, featured, sort, id) VALUES (?,?,?,?,?,?,?,?,?,?)",
      )
      .run(...params);
  } else {
    db()
      .prepare(
        "UPDATE dishes SET name=?, category=?, diet=?, price=?, description=?, image=?, available=?, featured=?, sort=? WHERE id=?",
      )
      .run(...params);
  }
}

export const getDish = (id: string) => {
  const r = db().prepare("SELECT * FROM dishes WHERE id = ?").get(id) as Row | undefined;
  return r ? toDish(r) : null;
};

export const deleteDish = (id: string) => db().prepare("DELETE FROM dishes WHERE id = ?").run(id);

export function saveCategory(c: Category, isNew: boolean) {
  if (isNew) db().prepare("INSERT INTO categories (label, sort, id) VALUES (?,?,?)").run(c.label, c.sort, c.id);
  else db().prepare("UPDATE categories SET label=?, sort=? WHERE id=?").run(c.label, c.sort, c.id);
}

export const deleteCategory = (id: string) => db().prepare("DELETE FROM categories WHERE id = ?").run(id);

/* ---------- Banners / offers ---------- */

export function getBanners(): Banner[] {
  return (db().prepare("SELECT * FROM banners ORDER BY sort, id").all() as Row[]).map(toBanner);
}

/** Banners to show today (IST): active and within their dates. */
export function getLiveBanners(): Banner[] {
  const today = istDate(new Date());
  return getBanners().filter((b) => b.active && (!b.startsOn || b.startsOn <= today) && (!b.endsOn || b.endsOn >= today));
}

export const getBanner = (id: number) => {
  const r = db().prepare("SELECT * FROM banners WHERE id = ?").get(id) as Row | undefined;
  return r ? toBanner(r) : null;
};

export function saveBanner(b: Omit<Banner, "id"> & { id?: number }) {
  const params = [
    b.title,
    b.subtitle,
    b.image,
    b.ctaLabel,
    b.ctaHref,
    b.active ? 1 : 0,
    b.startsOn,
    b.endsOn,
    b.sort,
  ];
  if (b.id) {
    db()
      .prepare(
        "UPDATE banners SET title=?, subtitle=?, image=?, cta_label=?, cta_href=?, active=?, starts_on=?, ends_on=?, sort=? WHERE id=?",
      )
      .run(...params, b.id);
  } else {
    db()
      .prepare(
        "INSERT INTO banners (title, subtitle, image, cta_label, cta_href, active, starts_on, ends_on, sort) VALUES (?,?,?,?,?,?,?,?,?)",
      )
      .run(...params);
  }
}

export const deleteBanner = (id: number) => db().prepare("DELETE FROM banners WHERE id = ?").run(id);

/* ---------- Orders ---------- */

export interface StoredOrder {
  number: string;
  createdAt: string;
  name: string;
  phone: string;
  mode: string;
  payment: string;
  total: number;
  details: Record<string, unknown>;
}

export function insertOrder(o: StoredOrder) {
  db()
    .prepare(
      "INSERT INTO orders (number, created_at, name, phone, mode, payment, total, details) VALUES (?,?,?,?,?,?,?,?)",
    )
    .run(o.number, o.createdAt, o.name, o.phone, o.mode, o.payment, o.total, JSON.stringify(o.details));
}

export function getRecentOrders(limit = 100): StoredOrder[] {
  return (db().prepare("SELECT * FROM orders ORDER BY id DESC LIMIT ?").all(limit) as Row[]).map((r) => ({
    number: r.number as string,
    createdAt: r.created_at as string,
    name: r.name as string,
    phone: r.phone as string,
    mode: r.mode as string,
    payment: r.payment as string,
    total: Number(r.total),
    details: JSON.parse(r.details as string),
  }));
}

/* ---------- Helpers ---------- */

/** YYYY-MM-DD in India time. */
export function istDate(d: Date) {
  return new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
}
