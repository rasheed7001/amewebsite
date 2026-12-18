#!/usr/bin/env node
/**
 * End-to-end test of the WhatsApp bot against a mock Graph API.
 *
 *   npm run build
 *   node --env-file=.env.local scripts/test-whatsapp.mjs
 *
 * Starts a fake Graph API (records what the bot sends), starts the built app on
 * port 3200 pointed at it, seeds a throwaway business "wa-test" in Supabase,
 * plays a full conversation through signed webhooks, checks the database, and
 * deletes all test data at the end. Real WhatsApp is never contacted.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { createClient } from "@supabase/supabase-js";

const BIZ = "wa-test";
const APP = "http://127.0.0.1:3200";
const MOCK_PORT = 4010;
const PHONE_ID = "100000000000001";
const SECRET = randomBytes(16).toString("hex");
const VERIFY = randomBytes(8).toString("hex");
const ADMIN_KEY = randomBytes(16).toString("hex");
const CUSTOMER = "919800000001";
const RUN = randomBytes(3).toString("hex");
const RZP_KEY = "rzp_test_" + randomBytes(6).toString("hex");
const RZP_SECRET = randomBytes(12).toString("hex");
const RZP_WEBHOOK = randomBytes(12).toString("hex");

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Run with --env-file=.env.local (needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY).");
  process.exit(1);
}
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- mock Graph API ---------- */
const sent = []; // { path, body }
let outId = 0;
let catalogBroken = false;
const rzp = []; // payment link requests
let linkN = 0; // simulate "catalog not connected to this number"
const mock = createServer((req, res) => {
  let data = "";
  req.on("data", (c) => (data += c));
  req.on("end", () => {
    const body = data ? JSON.parse(data) : {};
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/v1/payment_links") {
      const auth = req.headers.authorization === "Basic " + Buffer.from(`${RZP_KEY}:${RZP_SECRET}`).toString("base64");
      const n = ++linkN;
      rzp.push({ body, auth });
      if (!auth) return res.writeHead(401).end(JSON.stringify({ error: { description: "auth failed" } }));
      return res.end(JSON.stringify({ id: `plink_test${RUN}${n}`, short_url: `https://rzp.io/i/test${n}`, status: "created" }));
    }
    const ok = req.headers.authorization === "Bearer test-token";
    sent.push({ path: req.url, body, ok });
    if (!ok) return res.writeHead(401).end(JSON.stringify({ error: { message: "bad token", code: 190 } }));
    if (req.url.endsWith("/items_batch")) return res.end(JSON.stringify({ handles: ["handle-1"] }));
    if (catalogBroken && ["catalog_message", "product_list"].includes(body.interactive?.type)) {
      return res.writeHead(400).end(JSON.stringify({ error: { message: "Catalog not connected", code: 131009 } }));
    }
    res.end(JSON.stringify(body.status === "read" ? { success: true } : { messages: [{ id: `wamid.OUT${++outId}` }] }));
  });
});
await new Promise((r) => mock.listen(MOCK_PORT, "127.0.0.1", r));

/* ---------- test results ---------- */
let pass = 0, fail = 0;
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${extra}`); }
}

/* ---------- seed + app ---------- */
let app;
async function cleanup() {
  const { data: custs } = await sb.from("wa_customers").select("id").eq("business_id", BIZ);
  await sb.from("orders").delete().eq("business_id", BIZ);
  await sb.from("wa_customers").delete().eq("business_id", BIZ);
  await sb.from("wa_processed_messages").delete().eq("phone_number_id", PHONE_ID);
  await sb.from("wa_message_statuses").delete().eq("phone_number_id", PHONE_ID);
  for (const t of ["events", "banners", "dishes", "categories"]) await sb.from(t).delete().eq("business_id", BIZ);
  return custs?.length ?? 0;
}

try {
  await cleanup();
  const seed = spawnSync(process.execPath, ["scripts/import-to-supabase.mjs", "--seed", "--business", BIZ], { env: process.env, encoding: "utf8" });
  if (seed.status !== 0) throw new Error(`seeding failed: ${seed.stderr}`);

  app = spawn("npx", ["next", "start", "-p", "3200"], {
    env: {
      ...process.env,
      BUSINESS_ID: BIZ,
      ORDER_PREFIX: "WT",
      WA_TOKEN: "test-token",
      WA_PHONE_ID: PHONE_ID,
      WA_VERIFY_TOKEN: VERIFY,
      WA_APP_SECRET: SECRET,
      WA_CATALOG_ID: "900000000000001",
      WA_DISPLAY_NUMBER: "919800000000",
      WA_GRAPH_BASE: `http://127.0.0.1:${MOCK_PORT}`,
      DELIVERY_CHARGE: "30",
      ENABLE_COD: "true",
      ADMIN_KEY,
      SITE_URL: "http://127.0.0.1:3200",
      RAZORPAY_KEY_ID: RZP_KEY,
      RAZORPAY_KEY_SECRET: RZP_SECRET,
      RAZORPAY_WEBHOOK_SECRET: RZP_WEBHOOK,
      RAZORPAY_API_BASE: `http://127.0.0.1:${MOCK_PORT}`,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let appLog = "";
  app.stdout.on("data", (d) => (appLog += d));
  app.stderr.on("data", (d) => (appLog += d));
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${APP}/api/whatsapp/webhook`)).status) break; } catch {}
    await sleep(500);
  }

  /* ---------- helpers ---------- */
  let msgN = 0;
  const messages = () => sent.filter((s) => s.path.endsWith("/messages") && s.body.status !== "read");
  const textOf = (b) => b?.text?.body ?? b?.interactive?.body?.text ?? "";
  const buttonIds = (b) => (b?.interactive?.action?.buttons ?? []).map((x) => x.reply.id);
  const rowIds = (b) => (b?.interactive?.action?.sections ?? []).flatMap((s) => s.rows.map((r) => r.id));

  async function post(payload, sig) {
    const raw = JSON.stringify(payload);
    return fetch(`${APP}/api/whatsapp/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Hub-Signature-256": sig ?? "sha256=" + createHmac("sha256", SECRET).update(raw).digest("hex") },
      body: raw,
    });
  }
  const envelope = (message, name = "Test Customer") => ({
    object: "whatsapp_business_account",
    entry: [{ id: "waba", changes: [{ field: "messages", value: {
      messaging_product: "whatsapp",
      metadata: { display_phone_number: "919800000000", phone_number_id: PHONE_ID },
      contacts: [{ wa_id: CUSTOMER, ...(name ? { profile: { name } } : {}) }],
      messages: [{ from: CUSTOMER, timestamp: String(Math.floor(Date.now() / 1000)), ...message }],
    } }] }],
  });
  /** Sends a message and waits for the bot's reply (or `expect` replies). */
  async function say(message, { id, expect = 1, name } = {}) {
    const before = messages().length;
    const res = await post(envelope({ id: id ?? `wamid.TEST${RUN}${++msgN}`, ...message }, name));
    if (res.status !== 200) throw new Error(`webhook answered ${res.status}`);
    for (let i = 0; i < 40 && messages().length < before + expect; i++) await sleep(150);
    await sleep(expect === 0 ? 1500 : 100);
    return messages().slice(before).map((s) => s.body);
  }
  const text = (body) => say({ type: "text", text: { body } });
  const tap = (id, title = id) => say({ type: "interactive", interactive: { type: "button_reply", button_reply: { id, title } } });
  const pick = (id, title = id) => say({ type: "interactive", interactive: { type: "list_reply", list_reply: { id, title } } });

  /* ---------- tests ---------- */
  console.log("Webhook security");
  let r = await fetch(`${APP}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=12345`);
  check("verification echoes the challenge", r.status === 200 && (await r.text()) === "12345");
  r = await fetch(`${APP}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1`);
  check("wrong verify token is refused", r.status === 403);
  r = await post(envelope({ id: "wamid.BAD", type: "text", text: { body: "hi" } }), "sha256=" + "0".repeat(64));
  check("bad signature is refused (401)", r.status === 401);
  r = await post(envelope({ id: "wamid.BAD2", type: "text", text: { body: "hi" } }), "");
  check("missing signature is refused (401)", r.status === 401);

  console.log("Conversation");
  const links = async () => (await sb.from("wa_links").select("token_hash, expires_at, used_at").eq("business_id", BIZ)).data ?? [];
  const ctaUrl = (b) => b?.interactive?.action?.parameters?.url ?? "";
  let out = await say({ type: "text", text: { body: "hi" } });
  await sleep(600); // anything extra would arrive now
  const w = out[0]?.interactive;
  check("'hi' → exactly one message", out.length === 1 && messages().length === 1, String(messages().length));
  check("…a cta_url with the logo image header", w?.type === "cta_url" && w.header?.type === "image" && w.header.image.link === `${APP}/images/logo-whatsapp.png`, JSON.stringify(w)?.slice(0, 300));
  check("…greets by first name", textOf(out[0]).startsWith("Hi Test! 👋 Welcome to *") && textOf(out[0]).includes("Tap *Order Now*"), textOf(out[0]));
  check("…footer and 🛍️ Order Now button to /m/<token>", w?.footer?.text === "Reply MENU to order in chat · HELP for support" && w.action.parameters.display_text === "🛍️ Order Now" && new RegExp(`^${APP}/m/[A-Za-z0-9_-]{20,}$`).test(ctaUrl(out[0])), JSON.stringify(w?.action));
  check("bot marks the message read", sent.some((s) => s.body.status === "read"));
  check("Graph calls use the bearer token", sent.every((s) => s.ok));
  const firstUrl = ctaUrl(out[0]);
  let page0 = await (await fetch(firstUrl)).text();
  check("the welcome link opens the shop", page0.includes("Idly (1 Pc)"));
  const nLinks = (await links()).length;

  out = await text("hello!!");
  check("'hello' again within 30 min → only the short line", out.length === 1 && textOf(out[0]) === "Tap 🛍️ Order Now above, or reply MENU to order in chat.", textOf(out[0]));
  check("…and no new token", (await links()).length === nLinks);
  out = await text("asdf qwerty");
  check("unknown text within 30 min → the short line too", textOf(out[0]).startsWith("Tap 🛍️ Order Now above"));

  out = await text("Order now 🛍️");
  check("'order' within 30 min → the full welcome again", out.length === 1 && out[0]?.interactive?.type === "cta_url");
  check("…reusing the still-valid link (no new token)", ctaUrl(out[0]) === firstUrl && (await links()).length === nLinks);
  await sb.from("wa_links").update({ expires_at: new Date(Date.now() + 5 * 60_000).toISOString() }).eq("business_id", BIZ); // nearly expired
  out = await text("new link");
  check("'new link' with an (almost) expired link → a fresh token", ctaUrl(out[0]) !== firstUrl && /\/m\/[A-Za-z0-9_-]{20,}$/.test(ctaUrl(out[0])) && (await links()).length === nLinks + 1);

  await sb.from("wa_customers").update({ last_welcome_at: null }).eq("business_id", BIZ);
  out = await text("can i get some food");
  check("unknown text → the welcome, never 'Sorry, I didn't catch that'", out.length === 1 && out[0]?.interactive?.type === "cta_url" && !messages().some((m) => textOf(m.body).includes("didn't catch")));
  await sb.from("wa_customers").update({ last_welcome_at: null, name: null }).eq("business_id", BIZ);
  out = await say({ type: "text", text: { body: "hii" } }, { name: null });
  check("greeting after 30 min, no profile name → 'Hi there! 👋' welcome", out[0]?.interactive?.type === "cta_url" && textOf(out[0]).startsWith("Hi there! 👋 Welcome"), textOf(out[0]));

  out = await say({ type: "text", text: { body: "View menu" }, context: { from: "919800000000", id: "wamid.EARLIER" } });
  check("'View menu' as a quoted reply → category list (≤10 rows), one message", out.length === 1 && out[0]?.interactive?.type === "list" && rowIds(out[0]).length <= 10, JSON.stringify(out[0])?.slice(0, 200));
  out = await tap("menu", "View menu");
  check("'View menu' button → category list", out.length === 1 && out[0]?.interactive?.type === "list");
  out = await tap("old-template-button", "Track my order");
  check("an unknown button is matched by its title ('Track my order' → status)", textOf(out[0]).toLowerCase().includes("order"), textOf(out[0]));
  out = await say({ type: "sticker", sticker: { id: "x" } });
  check("a sticker gets one reply, not an error", out.length === 1);

  out = await pick("cats:0");
  const cats = rowIds(out[0]);
  check("category list (≤10 rows)", out[0]?.interactive?.type === "list" && cats.length > 0 && cats.length <= 10, cats.join());
  out = await pick("cats:1");
  check("second page of categories", rowIds(out[0]).length > 0);

  out = await pick("cat:dosa:0");
  const pl = out[0]?.interactive;
  check("with a catalog, a category opens a multi-select product list", pl?.type === "product_list" && pl.action.sections[0].product_items.length > 1 && pl.action.catalog_id === "900000000000001", JSON.stringify(pl)?.slice(0, 200));

  catalogBroken = true; // like the live number today: catalog not connected yet
  out = await say({ type: "interactive", interactive: { type: "list_reply", list_reply: { id: "cat:dosa:0", title: "Dosa" } } }, { expect: 2 });
  const dl = out.at(-1);
  const dishRows = rowIds(dl);
  check("catalog failure falls back to a numbered dish list", dl?.interactive?.type === "list" && dishRows.some((id) => id.startsWith("dish:")), dishRows.join());
  check("dish rows show their number", (dl?.interactive?.action?.sections?.[0]?.rows ?? []).filter((r) => r.id.startsWith("dish:")).every((r) => /^#\d+ · ₹/.test(r.description)));
  check("list explains typing numbers", textOf(dl).includes("type numbers"));
  const titlesOk = (dl?.interactive?.action?.sections ?? []).every((s) => s.rows.length <= 10 && s.rows.every((x) => x.title.length <= 24 && (x.description ?? "").length <= 72));
  check("list rows within WhatsApp limits", titlesOk);
  const before = messages().length;
  await pick("cats:0");
  check("after a catalog failure the bot doesn't keep retrying it", !messages().slice(before).some((m) => ["catalog_message", "product_list"].includes(m.body.interactive?.type)));

  const sku = "midnight-keema-dosa-mutton";
  await sb.from("dishes").update({ stock: 2 }).eq("business_id", BIZ).eq("id", sku);
  out = await pick(`dish:${sku}`);
  check("dish card offers Add buttons, capped by stock (2 left)", buttonIds(out[0]).join() === `add:${sku}:1,add:${sku}:2`, buttonIds(out[0]).join());
  check("low stock shown in footer", (out[0]?.interactive?.footer?.text ?? "").includes("Only 2 left"));

  out = await tap(`add:${sku}:2`, "Add 2");
  check("after adding, back to the same category with a checkout row", out[0]?.interactive?.type === "list" && rowIds(out[0])[0] === "cart" && textOf(out[0]).includes("Added 2 × Midnight Keema Dosa (Mutton)"), JSON.stringify(out[0])?.slice(0, 300));
  check("checkout row shows items and total", (out[0]?.interactive?.action?.sections?.[0]?.rows?.[0]?.description ?? "").includes("2 items · ₹763"));
  out = await pick("cart", "View cart");
  check("cart shows the bill with GST and delivery", /2 × Midnight Keema Dosa \(Mutton\)\s+₹698/.test(textOf(out[0])) && textOf(out[0]).includes("GST (5%)  ₹35") && textOf(out[0]).includes("Delivery  ₹30") && textOf(out[0]).includes("Total  ₹763"), textOf(out[0]));
  check("cart buttons", buttonIds(out[0]).join() === "checkout,menu,clear");

  const dupId = `wamid.TEST${RUN}dup`;
  await say({ type: "text", text: { body: "cart" } }, { id: dupId });
  out = await say({ type: "text", text: { body: "cart" } }, { id: dupId, expect: 0 });
  check("a retried webhook (same message id) is ignored", out.length === 0);

  out = await tap("checkout");
  check("first checkout asks for a location / address", out[0]?.interactive?.type === "location_request_message");
  out = await text("12");
  check("too-short address is rejected", textOf(out[0]).includes("full address"));
  out = await say({ type: "location", location: { latitude: 13.03, longitude: 80.25, name: "Test Towers", address: "TTK Road, Alwarpet" } });
  check("location pin asks for door number", textOf(out[0]).includes("door / flat number"));
  out = await text("Flat 4B, near the park");
  check("summary shows address and COD button", textOf(out[0]).includes("Flat 4B, near the park, Test Towers, TTK Road, Alwarpet") && buttonIds(out[0]).join() === "pay_online,pay_cod,cancel", textOf(out[0]) + buttonIds(out[0]).join());

  out = await text("hello is this ok");
  check("while waiting for the payment choice, other text re-shows the payment buttons", out.length === 1 && buttonIds(out[0]).includes("pay_cod") && textOf(out[0]).includes("Please confirm your order"));
  out = await tap("pay_cod", "Confirm · Cash");
  const confirmText = textOf(out[0]);
  const number = confirmText.match(/WT-\d{5}/)?.[0];
  check("order received with an order number, waiting for the restaurant", !!number && confirmText.includes("₹763") && confirmText.includes("received") && confirmText.includes("Waiting for the restaurant"), confirmText);
  out = await tap("pay_cod", "Confirm · Cash");
  check("a second tap does not place a duplicate order", !textOf(out[0]).includes("received!"));

  const { data: orders } = await sb.from("orders").select("*, order_items(*)").eq("business_id", BIZ);
  check("exactly one order in the database", orders?.length === 1, String(orders?.length));
  const o = orders?.[0] ?? {};
  check("order: whatsapp / cod / pending / unpaid", o.source === "whatsapp" && o.payment === "cod" && o.status === "pending" && o.payment_status === "unpaid");
  check("order totals 698 + 35 + 30 = 763", o.subtotal === 698 && o.tax === 35 && o.delivery_charge === 30 && o.total === 763);
  check("order has customer, phone and location", o.customer_id && o.phone === `+${CUSTOMER}` && o.details?.location?.latitude === 13.03);
  const { data: dish } = await sb.from("dishes").select("stock").eq("business_id", BIZ).eq("id", sku).single();
  check("stock not reduced until the restaurant confirms (still 2)", dish?.stock === 2, String(dish?.stock));
  await sb.from("dishes").update({ stock: 0 }).eq("business_id", BIZ).eq("id", sku); // as if confirmed

  out = await pick(`dish:${sku}`);
  check("sold-out dish can't be added", textOf(out[0]).includes("isn't available"));

  console.log("Typed dish numbers");
  out = await text("1 x 2, 3, 999");
  check("typing numbers adds several dishes at once", textOf(out[0]).includes("2 × Midnight Keema Dosa (Chicken)") && textOf(out[0]).includes("Your cart") && buttonIds(out[0])[0] === "checkout", textOf(out[0]));
  check("unknown numbers are reported", textOf(out[0]).includes("999"));
  out = await text("999");
  check("only unknown numbers → helpful message", textOf(out[0]).includes("couldn't find"));
  await text("clear");

  console.log("WhatsApp catalog cart");
  out = await say({ type: "order", order: { catalog_id: "900000000000001", product_items: [
    { product_retailer_id: "mutton-kothu-parotta", quantity: "1", item_price: 1, currency: "INR" },
    { product_retailer_id: "no-such-dish", quantity: "1", item_price: 1, currency: "INR" },
  ] } });
  check("catalog cart goes to checkout with the saved address", buttonIds(out[0]).join() === "addr_saved,addr_new,cancel", JSON.stringify(out[0]));
  out = await tap("addr_saved");
  check("summary re-priced from our menu (₹299 + ₹15 + ₹30 = ₹344), unknown item dropped", textOf(out[0]).includes("Total  ₹344") && !textOf(out[0]).includes("no-such-dish"), textOf(out[0]));
  out = await tap("cancel");
  check("cancel keeps the cart", textOf(out[0]).includes("cart is saved"));

  console.log("Other paths");
  out = await text("Hi! I'd like to order Mutton Kothu Parotta [mutton-kothu-parotta]");
  check("website link message opens that dish", buttonIds(out[0])[0] === "add:mutton-kothu-parotta:1");
  out = await text("status");
  check("status lists the order", textOf(out[0]).includes(number ?? "WT-") && textOf(out[0]).includes("Received"));
  out = await text("help");
  const { data: cust } = await sb.from("wa_customers").select("id, needs_human, name, saved_address").eq("business_id", BIZ).single();
  check("help flags the chat for a person", cust?.needs_human === true && textOf(out[0]).includes("team"));
  out = await text("random question about parking");
  check("while a person is handling it, the bot stays quiet", out.length === 0);
  check("customer name and address saved", cust?.name === "Test Customer" && cust?.saved_address?.startsWith("Flat 4B"));
  const { count: logged } = await sb.from("wa_messages").select("*", { count: "exact", head: true }).eq("customer_id", cust?.id);
  check("conversation is logged both ways", (logged ?? 0) > 20, String(logged));


  console.log("Mini shop (/m/<token>)");
  const shopLink = async () => {
    const o = await say({ type: "text", text: { body: "order" } });
    const url = o.find((m) => m?.interactive?.type === "cta_url")?.interactive.action.parameters.url ?? "";
    return url.split("/m/")[1] ?? "";
  };
  await text("menu"); // drain: the 'help' state from earlier is fine; keywords still work
  let token = await shopLink();
  check("'order' gives a one-time shop token", token.length >= 20);
  let page = await (await fetch(`${APP}/m/${token}`)).text();
  check("shop page lists dishes, categories and the saved address", page.includes("Idly (1 Pc)") && page.includes("Chicken Kothu Parotta") && page.includes("Flat 4B"), page.slice(0, 200));
  check("shop page is not indexed", page.includes('content="noindex'));
  page = await (await fetch(`${APP}/m/AAAAAAAAAAAAAAAAAAAAAAAAAAAA`)).text();
  check("unknown token → 'Link expired' with a wa.me button", page.includes("Link expired, message us on WhatsApp for a new one.") && page.includes("https://wa.me/919800000000"));

  const order = (body, t = token) => fetch(`${APP}/api/m/${t}/order`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  r = await order({ cart: {}, address: { saved: true }, payment: "cod" });
  check("empty cart refused (400)", r.status === 400);
  r = await order({ cart: { "idly-1-pc": 1 }, address: { text: "x" }, payment: "cod" });
  check("too-short address refused (400)", r.status === 400);
  r = await order({ cart: { "idly-1-pc": 999 }, address: { saved: true }, payment: "cod" });
  check("silly quantity refused (400)", r.status === 400);
  r = await order({ cart: { "idly-1-pc": 1 }, address: { saved: true }, payment: "bitcoin" });
  check("unknown payment refused (400)", r.status === 400);
  await sb.from("dishes").update({ stock: 1 }).eq("business_id", BIZ).eq("id", "ghee-podi-idly");
  r = await order({ cart: { "ghee-podi-idly": 2, "idly-1-pc": 1 }, address: { saved: true }, payment: "cod" });
  let j = await r.json();
  check("more than the stock → 409 naming the dish, nothing ordered", r.status === 409 && j.skipped?.[0]?.id === "ghee-podi-idly", JSON.stringify(j));
  await sb.from("dishes").update({ stock: null }).eq("business_id", BIZ).eq("id", "ghee-podi-idly");
  const before409 = (await sb.from("orders").select("id", { count: "exact", head: true }).eq("business_id", BIZ).eq("source", "web_whatsapp").neq("status", "cancelled")).count;
  check("…and the failed attempt left no live order", before409 === 0);

  let n0 = messages().length;
  r = await order({ cart: { "idly-1-pc": 3, "ghee-podi-idly": 1, "not-a-dish": 1 }, address: { saved: true }, note: "extra chutney", payment: "cod" });
  j = await r.json();
  check("unknown dish id → 409 (never silently dropped)", r.status === 409, JSON.stringify(j));
  r = await order({ cart: { "idly-1-pc": 3, "ghee-podi-idly": 1 }, address: { saved: true }, note: "extra chutney", payment: "cod" });
  j = await r.json();
  check("COD order placed from the shop", r.status === 200 && /^WT-\d{5}$/.test(j.orderNumber) && j.total === 288 && !j.payUrl, JSON.stringify(j));
  for (let i = 0; i < 30 && !messages().slice(n0).some((m) => textOf(m.body).includes(j.orderNumber)); i++) await sleep(150);
  check("WhatsApp 'order received' sent for the shop order", messages().slice(n0).some((m) => textOf(m.body).includes(`Order ${j.orderNumber} received!`) && textOf(m.body).includes("Cash on delivery")));
  let { data: so } = await sb.from("orders").select("*, order_items(*)").eq("business_id", BIZ).eq("number", j.orderNumber).single();
  check("order saved: source web_whatsapp, pending, COD, 246 + 12 + 30 = 288", so.source === "web_whatsapp" && so.status === "pending" && so.payment === "cod" && so.subtotal === 246 && so.tax === 12 && so.delivery_charge === 30 && so.total === 288 && so.order_items.length === 2 && so.details.note === "extra chutney");
  r = await order({ cart: { "idly-1-pc": 1 }, address: { saved: true }, payment: "cod" });
  check("the same link can't order twice (410)", r.status === 410);
  page = await (await fetch(`${APP}/m/${token}`)).text();
  check("used link shows 'already used'", page.includes("already used"));
  const expiredPage = await (await fetch(`${APP}/m/${token}x`)).text();
  check("tampered token → expired page", expiredPage.includes("Link expired"));

  console.log("Online payment (Razorpay)");
  const signRzp = (obj) => { const raw = JSON.stringify(obj); return { raw, sig: createHmac("sha256", RZP_WEBHOOK).update(raw).digest("hex") }; };
  const rzpHook = (obj, sig) => { const s = signRzp(obj); return fetch(`${APP}/api/payments/razorpay/webhook`, { method: "POST", headers: { "Content-Type": "application/json", "X-Razorpay-Signature": sig ?? s.sig }, body: s.raw }); };
  token = await shopLink();
  n0 = messages().length;
  r = await order({ cart: { "chicken-kothu-parotta": 2 }, address: { text: "22 Beach Road, Besant Nagar, near the church" }, payment: "online" });
  j = await r.json();
  const link1 = rzp.at(-1);
  check("online order returns the Razorpay link", r.status === 200 && j.payUrl?.startsWith("https://rzp.io/i/test"), JSON.stringify(j));
  check("payment link: right amount in paise, our order number, callback, basic auth", link1?.auth && link1.body.amount === j.total * 100 && link1.body.reference_id === j.orderNumber && link1.body.callback_url === "http://127.0.0.1:3200/m/paid" && link1.body.notify.sms === false);
  for (let i = 0; i < 30 && !messages().slice(n0).some((m) => m.body.interactive?.type === "cta_url"); i++) await sleep(150);
  const payMsg = messages().slice(n0).find((m) => m.body.interactive?.type === "cta_url")?.body;
  check("pay link also sent on WhatsApp as a 'Pay now' button", payMsg?.interactive.action.parameters.display_text === "Pay now" && payMsg.interactive.action.parameters.url === j.payUrl);
  ({ data: so } = await sb.from("orders").select("*").eq("business_id", BIZ).eq("number", j.orderNumber).single());
  check("order waits for payment (pending / pending)", so.status === "pending" && so.payment_status === "pending" && so.payment === "online" && so.payment_link_id);
  const { data: cu } = await sb.from("wa_customers").select("saved_address").eq("business_id", BIZ).single();
  check("new address remembered", cu.saved_address === "22 Beach Road, Besant Nagar, near the church");

  const paidEvent = (linkId, amount) => ({ event: "payment_link.paid", payload: { payment_link: { entity: { id: linkId, status: "paid" } }, payment: { entity: { id: "pay_TEST1", amount, status: "captured" } } } });
  r = await rzpHook(paidEvent(so.payment_link_id, so.total * 100), "00" + "ab".repeat(31));
  check("Razorpay webhook with a bad signature → 401", r.status === 401);
  await rzpHook(paidEvent(so.payment_link_id, 100));
  let { data: so2 } = await sb.from("orders").select("status,payment_status").eq("id", so.id).single();
  check("wrong amount does not confirm the order", so2.status === "pending" && so2.payment_status === "pending");
  n0 = messages().length;
  r = await rzpHook(paidEvent(so.payment_link_id, so.total * 100));
  ({ data: so2 } = await sb.from("orders").select("status,payment_status,details").eq("id", so.id).single());
  check("paid webhook → paid, still pending for the restaurant", r.status === 200 && so2.status === "pending" && so2.payment_status === "paid" && so2.details.razorpay_payment_id === "pay_TEST1");
  for (let i = 0; i < 30 && messages().length === n0; i++) await sleep(150);
  check("paid → WhatsApp 'order received' says paid online", messages().slice(n0).some((m) => textOf(m.body).includes(`Order ${j.orderNumber} received!`) && textOf(m.body).includes("Paid online")));
  n0 = messages().length;
  await rzpHook(paidEvent(so.payment_link_id, so.total * 100));
  await sleep(800);
  check("a repeated webhook doesn't confirm or message twice", messages().length === n0);

  token = await shopLink();
  r = await order({ cart: { "idly-1-pc": 2 }, address: { saved: true }, payment: "online" });
  j = await r.json();
  ({ data: so } = await sb.from("orders").select("*").eq("business_id", BIZ).eq("number", j.orderNumber).single());
  const cb = { razorpay_payment_id: "pay_TEST2", razorpay_payment_link_id: so.payment_link_id, razorpay_payment_link_reference_id: so.number, razorpay_payment_link_status: "paid" };
  const badCb = new URLSearchParams({ ...cb, razorpay_signature: "ab".repeat(32) });
  page = await (await fetch(`${APP}/m/paid?${badCb}`)).text();
  ({ data: so2 } = await sb.from("orders").select("status").eq("id", so.id).single());
  check("redirect with a forged signature confirms nothing", page.includes("Checking your payment") && so2.status === "pending");
  const sig = createHmac("sha256", RZP_SECRET).update(`${cb.razorpay_payment_link_id}|${cb.razorpay_payment_link_reference_id}|paid|${cb.razorpay_payment_id}`).digest("hex");
  page = await (await fetch(`${APP}/m/paid?${new URLSearchParams({ ...cb, razorpay_signature: sig })}`)).text();
  ({ data: so2 } = await sb.from("orders").select("status,payment_status").eq("id", so.id).single());
  check("signed redirect back from Razorpay records the payment", page.includes(`Order ${so.number} received`) && so2.status === "pending" && so2.payment_status === "paid");

  token = await shopLink();
  r = await order({ cart: { "idly-1-pc": 1 }, address: { saved: true }, payment: "online" });
  j = await r.json();
  ({ data: so } = await sb.from("orders").select("*").eq("business_id", BIZ).eq("number", j.orderNumber).single());
  n0 = messages().length;
  await rzpHook({ event: "payment_link.expired", payload: { payment_link: { entity: { id: so.payment_link_id, status: "expired" } } } });
  ({ data: so2 } = await sb.from("orders").select("status,payment_status").eq("id", so.id).single());
  for (let i = 0; i < 30 && messages().length === n0; i++) await sleep(150);
  check("expired link → order cancelled and customer told", so2.status === "cancelled" && so2.payment_status === "failed" && messages().slice(n0).some((m) => textOf(m.body).includes("expired")));

  console.log("Chat checkout with online payment");
  await text("clear");
  await tap(`add:mutton-kothu-parotta:1`, "Add 1");
  await tap("checkout");
  await tap("addr_saved");
  const nRz = rzp.length;
  out = await tap("pay_online", "Pay online");
  check("chat 'Pay online' sends a Razorpay 'Pay now' link", rzp.length === nRz + 1 && out[0]?.interactive?.type === "cta_url" && out[0].interactive.action.parameters.url.startsWith("https://rzp.io/i/"));
  const { count: chatPending } = await sb.from("orders").select("id", { count: "exact", head: true }).eq("business_id", BIZ).eq("source", "whatsapp").eq("payment_status", "pending");
  check("chat online order waits for payment", chatPending === 1);

  console.log("Statuses, links, admin API");
  r = await post({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: PHONE_ID }, statuses: [{ id: "wamid.OUT1", status: "delivered", recipient_id: CUSTOMER, timestamp: "1700000000" }] } }] }] });
  await sleep(1500);
  const { count: st } = await sb.from("wa_message_statuses").select("*", { count: "exact", head: true }).eq("phone_number_id", PHONE_ID);
  check("delivery status stored", r.status === 200 && st === 1);
  r = await post({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: "999" }, messages: [{ id: `wamid.TEST${RUN}other`, from: CUSTOMER, type: "text", text: { body: "hi" } }] } }] }] });
  await sleep(1200);
  check("messages for another phone number id are ignored", r.status === 200 && !sent.some((s) => s.path.includes("/999/")));

  r = await fetch(`${APP}/order/mutton-kothu-parotta`, { redirect: "manual" });
  const loc = r.headers.get("location") ?? "";
  check("/order/<dish> redirects to wa.me with the dish tag", r.status === 302 && loc.startsWith("https://wa.me/919800000000?text=") && decodeURIComponent(loc).includes("[mutton-kothu-parotta]"), loc);
  r = await fetch(`${APP}/order/not-a-dish`, { redirect: "manual" });
  check("unknown dish link falls back to /order", (r.headers.get("location") ?? "").endsWith("/order"));

  r = await fetch(`${APP}/api/admin/whatsapp/catalog-sync`, { method: "POST" });
  check("catalog sync without key is refused", r.status === 401);
  r = await fetch(`${APP}/api/admin/whatsapp/catalog-sync`, { method: "POST", headers: { "x-admin-key": ADMIN_KEY } });
  const sync = await r.json();
  const batch = sent.filter((s) => s.path.endsWith("/items_batch")).at(-1)?.body;
  check("catalog sync with x-admin-key sends the menu", r.status === 200 && sync.sent === 115 && batch?.requests?.length === 115, JSON.stringify(sync));
  const soldOut = batch?.requests?.find((q) => q.data.id === sku)?.data;
  check("catalog item format (price, image, out of stock)", soldOut?.price === "349.00 INR" && soldOut?.availability === "out of stock" && /\/api\/catalog-image\/midnight-keema-dosa-mutton\?v=/.test(soldOut?.image_link ?? "") && soldOut?.inventory === 0, JSON.stringify(soldOut));
  r = await fetch(`${APP}/api/admin/whatsapp/conversations`, { headers: { "x-admin-key": ADMIN_KEY } });
  const conv = await r.json();
  check("conversations API lists the chat", conv.conversations?.[0]?.waId === CUSTOMER);

  const errors = appLog.split("\n").filter((l) => /error/i.test(l) && !/catalog sync failed/.test(l));
  check("no server errors logged", errors.length === 0, errors.slice(0, 3).join("\n"));
} catch (e) {
  fail++;
  console.error("Test run failed:", e);
} finally {
  app?.kill();
  mock.close();
  const n = await cleanup().catch(() => "?");
  console.log(`\n${pass} passed, ${fail} failed. Test data removed (${n} test customer).`);
  process.exit(fail ? 1 : 0);
}
