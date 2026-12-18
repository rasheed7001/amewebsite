import "server-only";
import { DIET, type Category, type OrderableDish } from "../menu";
import { GST_RATE, MAX_QTY } from "../order";
import {
  ORDER_STATUSES,
  getCategories,
  getCustomerOrders,
  getOrderableDishes,
  type OrderStatus,
  type StoredOrder,
} from "../repo";
import { site } from "../site";
import { waConfig } from "./config";
import * as wa from "./graph";
import { LINK_HOURS, issueLink } from "./links";
import { paymentOptions, placeCustomerOrder, type Payment } from "./orders";
import {
  firstTimeSeen,
  getCustomer,
  logMessage,
  saveCustomer,
  saveStatus,
  touchCustomer,
  type Customer,
  type StateData,
} from "./store";

/**
 * The WhatsApp ordering bot.
 *
 * Flow: welcome → menu (WhatsApp catalog, or category/dish lists when no
 * catalog is connected) → cart → delivery address (typed, or a location pin
 * plus door number) → summary → Cash on delivery → order created through the
 * database (prices and stock re-checked there) and confirmed.
 *
 * Conversation state lives in wa_customers, so restarts lose nothing.
 * Payment is COD only for now; online payment slots in at `payButtons()` and
 * `placeOrder()`.
 */

/* ---------- Webhook payload types (the parts we use) ---------- */

interface InboundMessage {
  id: string;
  from: string;
  type: string;
  text?: { body: string };
  interactive?: { type: string; button_reply?: { id: string; title: string }; list_reply?: { id: string; title: string } };
  button?: { payload?: string; text?: string };
  order?: { catalog_id?: string; product_items?: { product_retailer_id: string; quantity: number | string }[]; text?: string };
  location?: { latitude: number; longitude: number; name?: string; address?: string };
}
interface ChangeValue {
  metadata?: { phone_number_id?: string };
  contacts?: { wa_id: string; profile?: { name?: string } }[];
  messages?: InboundMessage[];
  statuses?: Parameters<typeof saveStatus>[0][];
}
export interface WebhookPayload {
  object?: string;
  entry?: { changes?: { field?: string; value?: ChangeValue }[] }[];
}

/* ---------- Entry point ---------- */

// One message at a time per customer, so quick double-taps can't race.
const queues = new Map<string, Promise<void>>();
function serial(key: string, job: () => Promise<void>) {
  const next = (queues.get(key) ?? Promise.resolve()).then(job, job).catch((e) => console.error("[whatsapp]", e));
  queues.set(key, next);
  void next.finally(() => {
    if (queues.get(key) === next) queues.delete(key);
  });
  return next;
}

export async function handleWebhook(payload: WebhookPayload) {
  const cfg = waConfig();
  const jobs: Promise<void>[] = [];
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "messages" || !change.value) continue;
      const v = change.value;
      const phoneNumberId = v.metadata?.phone_number_id ?? "";
      if (phoneNumberId !== cfg.phoneId) {
        console.warn("[whatsapp] ignoring event for another phone number id");
        continue;
      }
      for (const s of v.statuses ?? []) await saveStatus(s, phoneNumberId);
      const names = new Map((v.contacts ?? []).map((c) => [c.wa_id, c.profile?.name ?? null]));
      for (const m of v.messages ?? []) {
        jobs.push(serial(`${phoneNumberId}:${m.from}`, () => handleMessage(phoneNumberId, m, names.get(m.from) ?? null)));
      }
    }
  }
  await Promise.all(jobs);
}

async function handleMessage(phoneNumberId: string, m: InboundMessage, name: string | null) {
  if (!m.id || !m.from) return;
  if (!(await firstTimeSeen(m.id, phoneNumberId))) return; // Meta retry of a message we already handled
  const customer = await touchCustomer(phoneNumberId, m.from, name);
  await logMessage(customer.id, "in", m.type, describe(m), m.id);
  void wa.markRead(m.id).catch(() => {});

  const chat = new Chat(customer);
  try {
    await chat.handle(m);
  } catch (e) {
    console.error("[whatsapp] handling message failed:", e);
    await chat.say("Sorry, something went wrong on our side. Please try again in a minute, or type *help* to reach our team.");
  }
}

function describe(m: InboundMessage): string {
  switch (m.type) {
    case "text":
      return m.text?.body ?? "";
    case "interactive":
      return `[tapped] ${m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? ""}`;
    case "button":
      return `[tapped] ${m.button?.text ?? ""}`;
    case "order":
      return `[cart] ${(m.order?.product_items ?? []).map((i) => `${i.quantity}× ${i.product_retailer_id}`).join(", ")}`;
    case "location":
      return `[location] ${[m.location?.name, m.location?.address].filter(Boolean).join(", ") || `${m.location?.latitude},${m.location?.longitude}`}`;
    default:
      return `[${m.type}]`;
  }
}

/* ---------- Pricing ---------- */

interface Priced {
  lines: { dish: OrderableDish; qty: number; sum: number }[];
  missing: string[];
  subtotal: number;
  tax: number;
  delivery: number;
  total: number;
}

function price(cart: Record<string, number>, dishes: OrderableDish[]): Priced {
  const bySku = new Map(dishes.map((d) => [d.id, d]));
  const lines: Priced["lines"] = [];
  const missing: string[] = [];
  for (const [sku, qty] of Object.entries(cart)) {
    const dish = bySku.get(sku);
    if (!dish || qty < 1) {
      missing.push(sku);
      continue;
    }
    const q = dish.stock === null ? qty : Math.min(qty, dish.stock);
    if (q < 1) {
      missing.push(sku);
      continue;
    }
    lines.push({ dish, qty: q, sum: dish.price * q });
  }
  const subtotal = lines.reduce((t, l) => t + l.sum, 0);
  const tax = Math.round(subtotal * GST_RATE);
  const delivery = lines.length ? waConfig().deliveryCharge : 0;
  return { lines, missing, subtotal, tax, delivery, total: subtotal + tax + delivery };
}

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

function billText(p: Priced) {
  const rows = p.lines.map((l) => `${l.qty} × ${l.dish.name}  ${rupees(l.sum)}`);
  rows.push("", `Subtotal  ${rupees(p.subtotal)}`, `GST (5%)  ${rupees(p.tax)}`);
  if (p.delivery) rows.push(`Delivery  ${rupees(p.delivery)}`);
  rows.push(`*Total  ${rupees(p.total)}*`);
  return rows.join("\n");
}

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Received",
  confirmed: "Confirmed · being prepared",
  shipped: "On the way 🛵",
  delivered: "Delivered ✅",
  cancelled: "Cancelled",
};

/* ---------- Conversation ---------- */

const PAGE = 8; // dish/category rows per list (WhatsApp allows 10: + "Checkout" and "More")

// When the catalog can't be shown (not connected yet, under review), don't retry
// on every tap: use lists for a while.
let catalogDownUntil = 0;
const catalogUsable = () => !!waConfig().catalogId && Date.now() > catalogDownUntil;
const catalogFailed = () => (catalogDownUntil = Date.now() + 10 * 60_000);

/**
 * Dish numbers, in menu order (category order, then dish order). Customers can
 * type "12x2, 15" to add several dishes at once.
 */
function numbered(dishes: OrderableDish[], cats: Category[]) {
  const catSort = new Map(cats.map((c, i) => [c.id, i]));
  const ordered = [...dishes].sort(
    (a, b) => (catSort.get(a.category) ?? 999) - (catSort.get(b.category) ?? 999) || a.sort - b.sort || a.name.localeCompare(b.name),
  );
  const byNo = new Map(ordered.map((d, i) => [i + 1, d]));
  const noOf = new Map(ordered.map((d, i) => [d.id, i + 1]));
  return { byNo, noOf };
}

/** "12x2, 15 , 31 x 3" → [[12,2],[15,1],[31,3]]; null if the text isn't a list of numbers. */
export function parseCodes(text: string): [number, number][] | null {
  const t = text.toLowerCase().replace(/\s*[x×*]\s*/g, "x").trim();
  if (!/^(#?\d{1,3}(x\d{1,2})?)([\s,;]+#?\d{1,3}(x\d{1,2})?)*$/.test(t)) return null;
  return t.split(/[\s,;]+/).map((tok) => {
    const [n, q] = tok.replace("#", "").split("x");
    return [Number(n), q ? Number(q) : 1] as [number, number];
  });
}

class Chat {
  private dishesCache: OrderableDish[] | null = null;
  constructor(private c: Customer) {}

  private get to() {
    return this.c.waId;
  }
  private get data(): StateData {
    return this.c.data ?? {};
  }
  private get cart(): Record<string, number> {
    return { ...(this.data.cart ?? {}) };
  }
  private async dishes() {
    return (this.dishesCache ??= await getOrderableDishes());
  }
  private async save(patch: Parameters<typeof saveCustomer>[1]) {
    await saveCustomer(this.c.id, patch);
    if (patch.state !== undefined) this.c.state = patch.state;
    if (patch.data !== undefined) this.c.data = patch.data;
    if (patch.savedAddress !== undefined) this.c.savedAddress = patch.savedAddress;
    if (patch.savedLocation !== undefined) this.c.savedLocation = patch.savedLocation;
    if (patch.needsHuman !== undefined) this.c.needsHuman = patch.needsHuman;
  }

  /* ----- sending (every outgoing message is logged) ----- */

  private async out(type: string, body: string, p: Promise<wa.SendResult>) {
    const r = await p;
    await logMessage(this.c.id, "out", type, r.ok ? body : `[not sent: ${r.error}] ${body}`, r.messageId);
    return r;
  }
  say(text: string) {
    return this.out("text", text, wa.sendText(this.to, text));
  }
  private buttons(text: string, buttons: wa.Button[], opts?: { footer?: string; imageUrl?: string | null }) {
    return this.out("buttons", `${text}\n[${buttons.map((b) => b.title).join("] [")}]`, wa.sendButtons(this.to, text, buttons, opts));
  }
  private list(text: string, button: string, sections: { title: string; rows: wa.ListRow[] }[]) {
    return this.out("list", `${text}\n${sections.flatMap((s) => s.rows.map((r) => `• ${r.title}`)).join("\n")}`, wa.sendList(this.to, text, button, sections));
  }

  /* ----- routing ----- */

  async handle(m: InboundMessage) {
    switch (m.type) {
      case "text":
        return this.onText((m.text?.body ?? "").trim());
      case "interactive":
        return this.onAction(m.interactive?.button_reply?.id ?? m.interactive?.list_reply?.id ?? "");
      case "button":
        return this.onAction(m.button?.payload ?? "");
      case "order":
        return this.onCatalogCart(m.order?.product_items ?? []);
      case "location":
        return this.onLocation(m.location!);
      default:
        if (this.c.needsHuman) return; // a person is handling this chat
        return this.say("I can read text messages and button taps. Type *menu* to see what's cooking, or *help* to reach our team.");
    }
  }

  private async onText(text: string) {
    const t = text.toLowerCase();
    // "Order on WhatsApp" links from the website end with [dish-id].
    const sku = text.match(/\[([a-z0-9-]{1,60})\]\s*$/)?.[1];
    if (sku) return this.showDish(sku);

    if (/^(menu|order|food)\b/.test(t)) return this.showMenu();
    if (/^(hi+|hello|hey|hai|start|vanakkam|good (morning|evening|night))\b/.test(t)) return this.welcome();
    if (/^(cart|my cart|basket)$/.test(t)) return this.showCart();
    if (/^checkout$/.test(t)) return this.checkout();
    if (/^(status|track|my orders?|orders?|where.*order)/.test(t)) return this.showOrders();
    if (/\b(delete|erase|remove) (my|all my) (data|details|info|information)\b/.test(t)) return this.deletionRequest();
    if (/^(help|agent|human|support|staff|call me|talk to)/.test(t)) return this.help();
    if (/^(cancel|stop|clear|reset)$/.test(t)) return this.clearCart();

    if (this.c.state === "awaiting_address") return this.onAddressText(text);
    const codes = parseCodes(text);
    if (codes) return this.addByNumbers(codes);
    if (this.c.needsHuman) return; // let staff reply

    return this.welcome("Sorry, I didn't catch that. 🙂");
  }

  private async onAction(id: string) {
    const [kind, a, b] = id.split(":");
    switch (kind) {
      case "menu":
        return this.showMenu();
      case "browse":
      case "cats":
        return this.showCategories(Number(a) || 0);
      case "cat":
        return this.showDishes(a, Number(b) || 0);
      case "dish":
        return this.showDish(a);
      case "add":
        return this.addToCart(a, Number(b));
      case "cart":
        return this.showCart();
      case "checkout":
        return this.checkout();
      case "clear":
        return this.clearCart();
      case "orders":
        return this.showOrders();
      case "help":
        return this.help();
      case "addr_saved":
        return this.useSavedAddress();
      case "addr_new":
        return this.askAddress();
      case "pay_cod":
        return this.placeOrder("cod");
      case "pay_online":
        return this.placeOrder("online");
      case "cancel":
        return this.cancelCheckout();
      default:
        return this.welcome();
    }
  }

  /* ----- screens ----- */

  async welcome(prefix?: string) {
    const cfg = waConfig();
    const hasCart = Object.keys(this.cart).length > 0;
    const hi = this.c.name ? `Hi ${this.c.name.split(" ")[0]}! ` : "Hi! ";
    const text = [
      prefix,
      `${hi}Welcome to *${cfg.businessName}* 🌙`,
      `Kothu parottas, dosas and Chettinad curries, ${site.hours.label}. Delivery with cash on delivery.`,
      "Tip: you can add several dishes at once by typing their numbers from the menu, like *12x2, 15*.",
    ]
      .filter(Boolean)
      .join("\n\n");
    await this.buttons(text, [
      { id: "menu", title: "View menu" },
      hasCart ? { id: "cart", title: "My cart" } : { id: "orders", title: "My orders" },
      { id: "help", title: "Help" },
    ]);
    await this.sendShopLink();
  }

  /** "🛍️ Order Now" button opening the mini shop with a fresh one-time link. */
  private async sendShopLink() {
    let token: string;
    try {
      token = await issueLink(this.c.id);
    } catch (e) {
      console.error("[whatsapp] shop link failed:", e instanceof Error ? e.message : e);
      return; // the chat menu still works
    }
    const url = `${waConfig().siteUrl}/m/${token}`;
    await this.out(
      "shop_link",
      "[shop link]",
      wa.sendCtaUrl(
        this.to,
        "🛍️ Prefer tapping through a menu? Open our quick-order page: pick several dishes, then check out in one go.",
        "🛍️ Order Now",
        url,
        `Link valid for ${LINK_HOURS} hours`,
      ),
    );
  }

  private async showMenu() {
    const cfg = waConfig();
    await this.sendShopLink();
    if (catalogUsable()) {
      const dishes = await this.dishes();
      const thumb = cfg.thumbnailSku || dishes.find((d) => d.featured)?.id || dishes[0]?.id || "";
      const r = await this.out(
        "catalog",
        "[catalog]",
        wa.sendCatalog(this.to, "Browse our menu, add dishes to your cart and tap *Send* to order. 🛒", thumb),
      );
      if (r.ok) return;
      catalogFailed();
    }
    return this.showCategories(0); // no catalog connected (or it failed): use lists
  }

  private async showCategories(page: number) {
    const [cats, dishes] = await Promise.all([getCategories(), this.dishes()]);
    const withDishes = cats
      .map((c) => ({ c, ds: dishes.filter((d) => d.category === c.id) }))
      .filter((x) => x.ds.length);
    if (!withDishes.length) return this.say("Our menu isn't available right now. Please try again a little later.");
    const slice = withDishes.slice(page * PAGE, page * PAGE + PAGE);
    const rows: wa.ListRow[] = slice.map(({ c, ds }) => ({
      id: `cat:${c.id}:0`,
      title: c.label,
      description: `${ds.length} dish${ds.length === 1 ? "" : "es"} · from ${rupees(Math.min(...ds.map((d) => d.price)))}`,
    }));
    if (withDishes.length > (page + 1) * PAGE) rows.push({ id: `cats:${page + 1}`, title: "More categories ›" });
    else if (page > 0) rows.push({ id: "cats:0", title: "‹ Back to start" });
    const checkout = await this.checkoutRow();
    if (checkout) rows.unshift(checkout);
    return this.list(
      page ? "More categories:" : "What are you craving tonight? Pick a category.\n\nYou can add several dishes, then check out once.",
      "Categories",
      [{ title: "Menu", rows }],
    );
  }

  /** A "🛒 Checkout" row for lists when the cart has something in it. */
  private async checkoutRow(): Promise<wa.ListRow | null> {
    const p = price(this.cart, await this.dishes());
    if (!p.lines.length) return null;
    const n = p.lines.reduce((t, l) => t + l.qty, 0);
    return { id: "cart", title: "🛒 View cart & checkout", description: `${n} item${n === 1 ? "" : "s"} · ${rupees(p.total)} incl. GST & delivery` };
  }

  private async showDishes(categoryId: string, page: number, prefix?: string) {
    const [cats, dishes] = await Promise.all([getCategories(), this.dishes()]);
    const cat = cats.find((c: Category) => c.id === categoryId);
    const ds = dishes.filter((d) => d.category === categoryId);
    if (!cat || !ds.length) return this.showCategories(0);

    // With a working catalog: one message where several dishes can be ticked into the cart.
    const cfg = waConfig();
    if (catalogUsable() && page === 0 && !prefix) {
      const r = await this.out(
        "product_list",
        `[product list] ${cat.label}`,
        wa.sendProductList(this.to, cat.label, "Tap dishes to add them to your cart, then tap *Send* to order. 🛒", cfg.catalogId, [
          { title: cat.label, skus: ds.slice(0, 30).map((d) => d.id) },
        ]),
      );
      if (r.ok) return;
      catalogFailed();
    }

    const { noOf } = numbered(dishes, cats);
    const slice = ds.slice(page * PAGE, page * PAGE + PAGE);
    const rows: wa.ListRow[] = slice.map((d) => ({
      id: `dish:${d.id}`,
      title: d.name,
      description: `#${noOf.get(d.id)} · ${rupees(d.price)} · ${DIET[d.diet].label}${d.name.length > 24 ? ` · ${d.name}` : ""}`,
    }));
    if (ds.length > (page + 1) * PAGE) rows.push({ id: `cat:${categoryId}:${page + 1}`, title: "More dishes ›" });
    else rows.push({ id: "cats:0", title: "‹ All categories" });
    const checkout = await this.checkoutRow();
    if (checkout) rows.unshift(checkout);
    const nos = slice.map((d) => noOf.get(d.id)!);
    const body = [
      prefix,
      `*${cat.label}*: tap a dish to add it.`,
      `Or type numbers to add several at once, e.g. *${nos[0]}x2, ${nos[1] ?? nos[0]}*`,
    ]
      .filter(Boolean)
      .join("\n\n");
    return this.list(body, "Dishes", [{ title: cat.label, rows }]);
  }

  private async showDish(sku: string) {
    const dish = (await this.dishes()).find((d) => d.id === sku);
    if (!dish) {
      return this.buttons("Sorry, that dish isn't available right now.", [{ id: "menu", title: "View menu" }]);
    }
    const left = dish.stock === null ? 3 : Math.min(3, dish.stock);
    const text = [`*${dish.name}*  ${rupees(dish.price)}`, DIET[dish.diet].label, dish.description, "", "How many would you like?"]
      .filter((x) => x !== undefined && x !== null)
      .join("\n")
      .replace(/\n{3,}/g, "\n\n");
    return this.buttons(
      text,
      Array.from({ length: left }, (_, i) => ({ id: `add:${dish.id}:${i + 1}`, title: `Add ${i + 1}` })),
      { imageUrl: dish.image, footer: dish.stock !== null && dish.stock <= 5 ? `Only ${dish.stock} left tonight` : undefined },
    );
  }

  private async addToCart(sku: string, qty: number) {
    const dish = (await this.dishes()).find((d) => d.id === sku);
    if (!dish || !Number.isInteger(qty) || qty < 1) return this.showMenu();
    const cart = this.cart;
    const max = Math.min(MAX_QTY, dish.stock ?? MAX_QTY);
    cart[sku] = Math.min((cart[sku] ?? 0) + qty, max);
    await this.save({ data: { ...this.data, cart }, state: "idle" });
    // Straight back to the same category so the next dish is one tap away.
    return this.showDishes(dish.category, 0, `✅ Added ${qty} × ${dish.name}.`);
  }

  private async addByNumbers(codes: [number, number][]) {
    const [cats, dishes] = await Promise.all([getCategories(), this.dishes()]);
    const { byNo } = numbered(dishes, cats);
    const cart = this.cart;
    const added: string[] = [];
    const unknown: number[] = [];
    for (const [no, qty] of codes) {
      const d = byNo.get(no);
      if (!d || qty < 1) {
        unknown.push(no);
        continue;
      }
      const max = Math.min(MAX_QTY, d.stock ?? MAX_QTY);
      cart[d.id] = Math.min((cart[d.id] ?? 0) + qty, max);
      added.push(`${qty} × ${d.name}`);
    }
    if (!added.length) {
      return this.buttons(`I couldn't find dish number${unknown.length > 1 ? "s" : ""} ${unknown.join(", ")}. Check the numbers in the menu list.`, [
        { id: "menu", title: "View menu" },
      ]);
    }
    await this.save({ data: { ...this.data, cart }, state: "idle" });
    const note = unknown.length ? `\n_No dish with number ${unknown.join(", ")}, skipped._` : "";
    return this.showCart(`✅ Added ${added.join(", ")}.${note}`);
  }

  private async onCatalogCart(items: { product_retailer_id: string; quantity: number | string }[]) {
    // WhatsApp's cart holds the full quantity for each dish it contains; keep
    // anything else already added through the lists.
    const cart: Record<string, number> = this.cart;
    for (const i of items) {
      const q = Math.round(Number(i.quantity));
      if (i.product_retailer_id && q > 0) cart[i.product_retailer_id] = Math.min(q, MAX_QTY);
    }
    await this.save({ data: { ...this.data, cart }, state: "idle" });
    const p = price(cart, await this.dishes());
    if (!p.lines.length) return this.buttons("Sorry, none of those dishes are available right now.", [{ id: "menu", title: "View menu" }]);
    return this.checkout();
  }

  private async showCart(prefix?: string) {
    const p = price(this.cart, await this.dishes());
    if (!p.lines.length) {
      return this.buttons(`${prefix ? prefix + "\n\n" : ""}Your cart is empty.`, [{ id: "menu", title: "View menu" }]);
    }
    const note = p.missing.length ? "\n\n_Some dishes are no longer available and were left out._" : "";
    return this.buttons(`${prefix ? prefix + "\n\n" : ""}🛒 *Your cart*\n\n${billText(p)}${note}`, [
      { id: "checkout", title: "Checkout" },
      { id: "menu", title: "Add more" },
      { id: "clear", title: "Clear cart" },
    ]);
  }

  private async clearCart() {
    await this.save({ data: { ...this.data, cart: {} }, state: "idle" });
    return this.buttons("Your cart is cleared.", [{ id: "menu", title: "View menu" }]);
  }

  /* ----- checkout ----- */

  private async checkout() {
    const p = price(this.cart, await this.dishes());
    if (!p.lines.length) return this.showCart();
    if (this.c.savedAddress) {
      await this.save({ state: "idle" });
      return this.buttons(`📍 Deliver to your saved address?\n\n${this.c.savedAddress}`, [
        { id: "addr_saved", title: "Yes, deliver here" },
        { id: "addr_new", title: "New address" },
        { id: "cancel", title: "Cancel" },
      ]);
    }
    return this.askAddress();
  }

  private async askAddress() {
    await this.save({ state: "awaiting_address", data: { ...this.data, address: undefined, location: null } });
    const r = await this.out(
      "location_request",
      "[location request]",
      wa.sendLocationRequest(
        this.to,
        "📍 Where should we deliver?\n\nShare your location pin, or type your full address (door / flat no., street, area, landmark).",
      ),
    );
    if (!r.ok) await this.say("📍 Where should we deliver? Please type your full address (door / flat no., street, area, landmark).");
  }

  private async onLocation(loc: NonNullable<InboundMessage["location"]>) {
    if (this.c.state !== "awaiting_address") {
      if (!Object.keys(this.cart).length) return this.welcome("Thanks for the location! Add some dishes first. 🙂");
      await this.save({ state: "awaiting_address" });
    }
    const location = { latitude: loc.latitude, longitude: loc.longitude, name: loc.name, address: loc.address };
    await this.save({ data: { ...this.data, location } });
    return this.say("Got your pin 👍 Now please type your *door / flat number and a landmark* so our rider can find you.");
  }

  private async onAddressText(text: string) {
    if (text.length < 8 || text.length > 300) {
      return this.say("Please type the full address: door / flat no., street, area and a landmark.");
    }
    const loc = this.data.location;
    const pinText = loc ? [loc.name, loc.address].filter(Boolean).join(", ") : "";
    const address = pinText && !text.includes(pinText) ? `${text}, ${pinText}` : text;
    await this.save({
      state: "confirming",
      data: { ...this.data, address },
      savedAddress: address,
      savedLocation: loc ?? null,
    });
    return this.showSummary();
  }

  private async useSavedAddress() {
    if (!this.c.savedAddress) return this.askAddress();
    await this.save({
      state: "confirming",
      data: { ...this.data, address: this.c.savedAddress, location: this.c.savedLocation ?? null },
    });
    return this.showSummary();
  }

  private payButtons(): wa.Button[] {
    const opts = paymentOptions();
    const b: wa.Button[] = [];
    if (opts.online) b.push({ id: "pay_online", title: "Pay online" });
    if (opts.cod) b.push({ id: "pay_cod", title: opts.online ? "Cash on delivery" : "Confirm · Cash" });
    if (b.length < 2) b.push({ id: "addr_new", title: "Change address" });
    b.push({ id: "cancel", title: "Cancel" });
    return b.slice(0, 3);
  }

  private async showSummary() {
    const p = price(this.cart, await this.dishes());
    if (!p.lines.length) return this.showCart();
    const opts = paymentOptions();
    if (!opts.cod && !opts.online) {
      return this.say(`Ordering is paused right now. Please call us on ${site.phone} to place this order.`);
    }
    const text = [
      "*Please confirm your order*",
      "",
      billText(p),
      "",
      `📍 ${this.data.address}`,
      opts.online && opts.cod ? "Pay online now, or cash on delivery:" : opts.online ? "💳 Pay online to confirm" : "💵 Pay cash on delivery",
    ].join("\n");
    return this.buttons(text, this.payButtons());
  }

  private async cancelCheckout() {
    await this.save({ state: "idle" });
    return this.buttons("No problem, your cart is saved.", [
      { id: "menu", title: "View menu" },
      { id: "cart", title: "My cart" },
    ]);
  }

  private async placeOrder(payment: Payment) {
    if (this.c.state !== "confirming" || !this.data.address) {
      // Already placed (double tap) or the summary is stale.
      if (!Object.keys(this.cart).length) return this.showOrders();
      return this.checkout();
    }
    const dishes = await this.dishes();
    const p = price(this.cart, dishes);
    if (!p.lines.length) return this.showCart();
    if (p.missing.length) {
      const cart = Object.fromEntries(p.lines.map((l) => [l.dish.id, l.qty]));
      await this.save({ data: { ...this.data, cart }, state: "idle" });
      return this.showCart("Some dishes just sold out, so I've updated your cart. Please check it and tap Checkout again.");
    }

    // Lock the conversation first so a second tap can't place a duplicate.
    await this.save({ state: "idle" });
    const r = await placeCustomerOrder({
      customer: this.c,
      source: "whatsapp",
      items: p.lines.map((l) => ({ dish_id: l.dish.id, qty: l.qty })),
      address: this.data.address,
      location: this.data.location ?? null,
      payment,
    });
    if (r.ok) return; // confirmation or payment link already sent
    if (r.reason === "changed") {
      const names = r.skipped.map((s) => `${s.name} (${s.reason})`).join(", ");
      return this.buttons(`Sorry, some dishes changed just now: ${names}. Please check your cart and try again.`, [
        { id: "cart", title: "My cart" },
        { id: "menu", title: "View menu" },
      ]);
    }
    await this.save({ state: "confirming" }); // let them pick another way to pay
    return this.buttons(r.message, this.payButtons());
  }

  /* ----- orders & help ----- */

  private async showOrders() {
    const orders = await getCustomerOrders(this.c.id, 3);
    if (!orders.length) return this.buttons("You haven't ordered on WhatsApp yet.", [{ id: "menu", title: "View menu" }]);
    const text = orders
      .map((o) =>
        [
          `*${o.number}* · ${rupees(o.total)} · ${STATUS_LABEL[o.status]}`,
          o.items.map((i) => `${i.qty} × ${i.name}`).join(", "),
          o.trackingUrl && o.status === "shipped" ? `Track: ${o.trackingUrl}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
      )
      .join("\n\n");
    return this.buttons(`📦 *Your recent orders*\n\n${text}`, [
      { id: "menu", title: "Order again" },
      { id: "help", title: "Help" },
    ]);
  }

  private async deletionRequest() {
    await this.save({ needsHuman: true });
    return this.say(
      "We've received your request to delete your data. Our team will remove your saved address, location and chat history within 30 days and confirm here. Order records we must keep by law are kept only for that purpose.",
    );
  }

  private async help() {
    await this.save({ needsHuman: true });
    return this.say(
      `🙋 Someone from our team will reply here shortly.\n\nIn a hurry? Call us on ${site.phone} (${site.hours.label}).\nType *menu* any time to order.`,
    );
  }
}

/* ---------- Called from the admin ---------- */

/** Tells a WhatsApp customer their order status changed. */
export async function notifyOrderStatus(order: StoredOrder) {
  if (order.source === "website" || !order.customerId || !ORDER_STATUSES.includes(order.status)) return;
  const customer = await getCustomer(order.customerId);
  if (!customer) return;
  const n = order.number;
  const text: Partial<Record<OrderStatus, string>> = {
    confirmed: `✅ Your order *${n}* is confirmed and being prepared.`,
    shipped: `🛵 Your order *${n}* is on the way!${order.trackingUrl ? `\nTrack it here: ${order.trackingUrl}` : ""}${order.paymentStatus === "paid" ? "" : `\nPlease keep ${rupees(order.total)} ready in cash.`}`,
    delivered: `🎉 Order *${n}* delivered. Enjoy your meal, and thank you for ordering from ${waConfig().businessName}!`,
    cancelled: `❌ Your order *${n}* has been cancelled. If this is unexpected, reply *help* or call ${site.phone}.`,
  };
  const body = text[order.status];
  if (!body) return;
  // Free-form messages only reach customers who wrote to us in the last 24 hours;
  // after that Meta requires an approved template (see WHATSAPP_SETUP.md).
  const r = await wa.sendText(customer.waId, body);
  await logMessage(customer.id, "out", "status", r.ok ? body : `[not sent: ${r.error}] ${body}`, r.messageId);
}

/** A staff reply typed in the admin. */
export async function sendStaffReply(customerId: number, text: string) {
  const customer = await getCustomer(customerId);
  if (!customer) throw new Error("That customer no longer exists.");
  const r = await wa.sendText(customer.waId, text);
  await logMessage(customer.id, "out", "staff", r.ok ? text : `[not sent: ${r.error}] ${text}`, r.messageId);
  if (!r.ok) throw new Error(`WhatsApp didn't accept the message: ${r.error}`);
}
