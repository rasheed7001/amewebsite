import "server-only";
import { isOrderable, type Banner, type Category, type Diet, type Dish, type OrderableDish } from "./menu";
import { BUSINESS_ID, must, sb } from "./supabase";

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
  stock: r.stock === null || r.stock === undefined ? null : Number(r.stock),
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

export async function getCategories(): Promise<Category[]> {
  const rows = must(
    await sb().from("categories").select("id,label,sort").eq("business_id", BUSINESS_ID()).order("sort").order("label"),
    "Loading categories",
  );
  return (rows ?? []).map((r) => ({ id: r.id, label: r.label, sort: Number(r.sort) }));
}

export async function getDishes(): Promise<Dish[]> {
  const rows = must(
    await sb().from("dishes").select("*").eq("business_id", BUSINESS_ID()).order("sort").order("name"),
    "Loading dishes",
  );
  return (rows as Row[]).map(toDish);
}

export async function getOrderableDishes(): Promise<OrderableDish[]> {
  return (await getDishes()).filter(isOrderable);
}

export async function getFeaturedDishes(): Promise<Dish[]> {
  return (await getDishes()).filter((d) => d.featured && d.available);
}

export async function getDish(id: string): Promise<Dish | null> {
  const row = must(
    await sb().from("dishes").select("*").eq("business_id", BUSINESS_ID()).eq("id", id).maybeSingle(),
    "Loading dish",
  );
  return row ? toDish(row as Row) : null;
}

export async function saveDish(d: Omit<Dish, "sort"> & { sort?: number }, isNew: boolean) {
  const row = {
    business_id: BUSINESS_ID(),
    id: d.id,
    name: d.name,
    category: d.category,
    diet: d.diet,
    price: d.price,
    description: d.description,
    image: d.image,
    available: d.available,
    featured: d.featured,
    sort: d.sort ?? 0,
    stock: d.stock,
    updated_at: new Date().toISOString(),
  };
  if (isNew) must(await sb().from("dishes").insert(row), "Adding dish");
  else must(await sb().from("dishes").update(row).eq("business_id", BUSINESS_ID()).eq("id", d.id), "Saving dish");
}

export async function deleteDish(id: string) {
  must(await sb().from("dishes").delete().eq("business_id", BUSINESS_ID()).eq("id", id), "Deleting dish");
}

export async function saveCategory(c: Category, isNew: boolean) {
  if (isNew) must(await sb().from("categories").insert({ business_id: BUSINESS_ID(), ...c }), "Adding category");
  else
    must(
      await sb().from("categories").update({ label: c.label, sort: c.sort }).eq("business_id", BUSINESS_ID()).eq("id", c.id),
      "Saving category",
    );
}

export async function deleteCategory(id: string) {
  must(await sb().from("categories").delete().eq("business_id", BUSINESS_ID()).eq("id", id), "Deleting category");
}

/* ---------- Banners / offers ---------- */

export async function getBanners(): Promise<Banner[]> {
  const rows = must(
    await sb().from("banners").select("*").eq("business_id", BUSINESS_ID()).order("sort").order("id"),
    "Loading banners",
  );
  return (rows as Row[]).map(toBanner);
}

/** Banners to show today (IST): active and within their dates. */
export async function getLiveBanners(): Promise<Banner[]> {
  const today = istDate(new Date());
  return (await getBanners()).filter(
    (b) => b.active && (!b.startsOn || b.startsOn <= today) && (!b.endsOn || b.endsOn >= today),
  );
}

export async function getBanner(id: number): Promise<Banner | null> {
  const row = must(
    await sb().from("banners").select("*").eq("business_id", BUSINESS_ID()).eq("id", id).maybeSingle(),
    "Loading banner",
  );
  return row ? toBanner(row as Row) : null;
}

export async function saveBanner(b: Omit<Banner, "id"> & { id?: number }) {
  const row = {
    title: b.title,
    subtitle: b.subtitle,
    image: b.image,
    cta_label: b.ctaLabel,
    cta_href: b.ctaHref,
    active: b.active,
    starts_on: b.startsOn,
    ends_on: b.endsOn,
    sort: b.sort,
  };
  if (b.id) must(await sb().from("banners").update(row).eq("business_id", BUSINESS_ID()).eq("id", b.id), "Saving banner");
  else must(await sb().from("banners").insert({ business_id: BUSINESS_ID(), ...row }), "Adding banner");
}

export async function deleteBanner(id: number) {
  must(await sb().from("banners").delete().eq("business_id", BUSINESS_ID()).eq("id", id), "Deleting banner");
}

/* ---------- Orders ---------- */

export type OrderSource = "website" | "whatsapp" | "web_whatsapp";
export type OrderStatus = "pending" | "confirmed" | "shipped" | "delivered" | "cancelled";
export const ORDER_STATUSES: OrderStatus[] = ["pending", "confirmed", "shipped", "delivered", "cancelled"];

export interface OrderItem {
  dish_id: string;
  name: string;
  unit_price: number;
  qty: number;
  line_total: number;
}

export interface StoredOrder {
  id: number;
  number: string;
  createdAt: string;
  source: OrderSource;
  status: OrderStatus;
  name: string;
  phone: string;
  mode: string;
  payment: string | null;
  paymentStatus: string;
  subtotal: number;
  tax: number;
  deliveryCharge: number;
  total: number;
  address: string | null;
  details: Record<string, unknown>;
  customerId: number | null;
  phoneNumberId: string | null;
  paymentLinkUrl: string | null;
  trackingUrl: string | null;
  items: OrderItem[];
}

export const toOrder = (r: Row): StoredOrder => ({
  id: Number(r.id),
  number: (r.number as string) ?? "",
  createdAt: r.created_at as string,
  source: r.source as StoredOrder["source"],
  status: r.status as OrderStatus,
  name: (r.name as string) ?? "",
  phone: (r.phone as string) ?? "",
  mode: r.mode as string,
  payment: (r.payment as string) ?? null,
  paymentStatus: r.payment_status as string,
  subtotal: Number(r.subtotal),
  tax: Number(r.tax),
  deliveryCharge: Number(r.delivery_charge),
  total: Number(r.total),
  address: (r.address as string) ?? null,
  details: (r.details as Record<string, unknown>) ?? {},
  customerId: r.customer_id === null || r.customer_id === undefined ? null : Number(r.customer_id),
  phoneNumberId: (r.phone_number_id as string) ?? null,
  paymentLinkUrl: (r.payment_link_url as string) ?? null,
  trackingUrl: (r.tracking_url as string) ?? null,
  items: ((r.order_items as OrderItem[]) ?? []).map((i) => ({ ...i, qty: Number(i.qty) })),
});

export interface CreateOrderInput {
  source: OrderSource;
  name: string;
  phone: string;
  mode: string;
  payment?: string | null;
  address?: string | null;
  details?: Record<string, unknown>;
  customerId?: number | null;
  phoneNumberId?: string | null;
  deliveryCharge?: number;
  taxRate: number;
  items: { dish_id: string; qty: number }[];
}

export interface CreateOrderResult {
  order: StoredOrder | null;
  skipped: { dish_id: string; name: string; reason: string }[];
}

/** Creates an order + items atomically; prices and stock come from the database. */
export async function createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
  const res = must(
    await sb().rpc("create_order", {
      p: {
        business_id: BUSINESS_ID(),
        source: input.source,
        name: input.name,
        phone: input.phone,
        mode: input.mode,
        payment: input.payment ?? null,
        address: input.address ?? null,
        details: input.details ?? {},
        customer_id: input.customerId ?? null,
        phone_number_id: input.phoneNumberId ?? null,
        delivery_charge: input.deliveryCharge ?? 0,
        tax_rate: input.taxRate,
        number_prefix: process.env.ORDER_PREFIX || "MX",
        items: input.items,
      },
    }),
    "Creating order",
  ) as { order: Row | null; items: OrderItem[]; skipped: CreateOrderResult["skipped"] };
  return {
    order: res.order ? toOrder({ ...res.order, order_items: res.items }) : null,
    skipped: res.skipped ?? [],
  };
}

/** Marks an order confirmed (and optionally paid) and reduces stock exactly once. */
export async function confirmOrder(orderId: number, paymentStatus?: "paid" | "unpaid" | "pending") {
  const row = must(
    await sb().rpc("confirm_order", { p_order_id: orderId, p_payment_status: paymentStatus ?? null }),
    "Confirming order",
  ) as Row;
  return getOrder(Number(row.id));
}

export async function getOrder(id: number): Promise<StoredOrder | null> {
  const row = must(
    await sb().from("orders").select("*, order_items(*)").eq("business_id", BUSINESS_ID()).eq("id", id).maybeSingle(),
    "Loading order",
  );
  return row ? toOrder(row as Row) : null;
}

export async function getOrders(opts: { status?: string; source?: string; limit?: number } = {}): Promise<StoredOrder[]> {
  let q = sb()
    .from("orders")
    .select("*, order_items(*)")
    .eq("business_id", BUSINESS_ID())
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 200);
  if (opts.status) q = q.eq("status", opts.status);
  if (opts.source) q = q.eq("source", opts.source);
  return (must(await q, "Loading orders") as Row[]).map(toOrder);
}

export async function getOrderByPaymentLink(linkId: string): Promise<StoredOrder | null> {
  const row = must(
    await sb().from("orders").select("*, order_items(*)").eq("business_id", BUSINESS_ID()).eq("payment_link_id", linkId).maybeSingle(),
    "Loading order",
  );
  return row ? toOrder(row as Row) : null;
}

/** Latest orders placed by one WhatsApp customer. */
export async function getCustomerOrders(customerId: number, limit = 3): Promise<StoredOrder[]> {
  const rows = must(
    await sb()
      .from("orders")
      .select("*, order_items(*)")
      .eq("business_id", BUSINESS_ID())
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false })
      .limit(limit),
    "Loading orders",
  );
  return ((rows ?? []) as Row[]).map(toOrder);
}

export async function updateOrder(id: number, patch: Record<string, unknown>) {
  const row = must(
    await sb()
      .from("orders")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("business_id", BUSINESS_ID())
      .eq("id", id)
      .select("*, order_items(*)")
      .maybeSingle(),
    "Updating order",
  );
  return row ? toOrder(row as Row) : null;
}

/* ---------- Analytics events ---------- */

export async function insertEvent(e: Record<string, unknown>) {
  must(await sb().from("events").insert({ business_id: BUSINESS_ID(), ...e }), "Recording event");
}

/* ---------- Helpers ---------- */

/** YYYY-MM-DD in India time. */
export function istDate(d: Date) {
  return new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
}
