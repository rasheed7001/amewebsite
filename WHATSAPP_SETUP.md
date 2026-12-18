# WhatsApp ordering: setup

Customers chat with the restaurant's WhatsApp number to browse the menu, build a cart, give a delivery address and order with **cash on delivery**. Orders land in **Admin → Orders** (channel "WhatsApp") and chats in **Admin → WhatsApp**.

Online payment (Razorpay) is built but switched off: it turns on only when all three `RAZORPAY_*` variables are set. Until then everything is cash on delivery.

## How it works

```
Customer ──WhatsApp──► Meta Cloud API ──webhook──► https://ame.nextaiq.in/api/whatsapp/webhook
                                                     │  checks X-Hub-Signature-256 (WA_APP_SECRET)
                                                     │  answers 200 at once, then:
                                                     ▼
                                           bot (src/lib/whatsapp/bot.ts)
                                           state in Supabase: wa_customers
                                           orders via create_order (prices + stock re-checked)
```

Conversation:
1. **Hi** (or anything the bot doesn't recognise) → ONE welcome message: logo (`public/images/logo-whatsapp.png`), greeting and a **🛍️ Order Now** button to the mini shop. Within 30 minutes of a welcome, a greeting or unknown text gets a one-line reminder instead (`wa_customers.last_welcome_at`).
2. **menu** → category list, then dish lists (or WhatsApp product lists once the catalog works).
3. Dish → *Add 1 / 2 / 3* (capped by stock) → cart with the bill:
   subtotal + 5% GST + `DELIVERY_CHARGE` = total.
4. **Checkout** → saved address, or a location pin plus door number, or a typed address.
5. Summary → **Confirm · Cash** → order created as **pending**, and the customer gets "Order received, waiting for the restaurant to confirm". When staff set it to **confirmed** in Admin → Orders, stock is reduced and the customer gets the full confirmation.
6. **status** shows their last 3 orders. **help** flags the chat for staff, and the bot goes quiet until staff click *Mark handled*.
7. When staff change an order's status in Admin → Orders, the customer is told on WhatsApp: confirmed, on the way (with tracking link), delivered or cancelled.

**Mini shop.** The welcome's **🛍️ Order Now** button opens `https://ame.nextaiq.in/m/<token>`: a phone ordering page with categories, search, a cart and checkout. The link is personal, works for 2 hours and places one order (table `wa_links`, migrations `0003` and `0004`). A still-valid link is reused; links are HMAC(`LINK_SECRET`, nonce), so the database alone can't rebuild one. Shop orders appear in Admin → Orders as "WhatsApp mini shop" and get the same WhatsApp confirmation and status messages. An old or used link shows "Link expired" with a WhatsApp button.

**Turning on online payment later:** set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` in hPanel, and in the Razorpay dashboard add the webhook `https://ame.nextaiq.in/api/payments/razorpay/webhook` with the same secret and the events `payment_link.paid`, `payment_link.expired`, `payment_link.cancelled`.

Words the bot understands (any case, punctuation and emoji ignored, also as quoted replies and button titles): *hi / hello / vanakkam*, *order / shop / link / new link* (always resends the welcome), *menu / categories*, *status / track / my order*, *help / agent / support / call me*, *cart*, *checkout*, *cancel*. While the bot waits for an address or a payment choice, only a message that is exactly a keyword counts as one.
The website link `/order/<dish-id>` opens WhatsApp with that dish ready to add.

## 1. Meta setup (once)

You need a Meta Business account and an app with the **WhatsApp** product (you are a Tech Provider, so use your app).

1. **developers.facebook.com → your app → WhatsApp → API Setup**: add or register the restaurant's phone number. Note:
   - **Phone number ID** → `WA_PHONE_ID`
   - **WhatsApp Business Account ID** → `WA_WABA_ID`
   - the number in international format without `+` (e.g. `919566188816`) → `WA_DISPLAY_NUMBER`
2. **Access token**: create a **System User** in Business Settings, give it the app and the WhatsApp account with *Full control*, and generate a permanent token with `whatsapp_business_messaging`, `whatsapp_business_management` and `catalog_management` → `WA_TOKEN`. Don't use the 24-hour test token in production.
3. **App secret**: App settings → Basic → App secret → `WA_APP_SECRET`.
4. **Verify token**: make up a long random string (`openssl rand -hex 24`) → `WA_VERIFY_TOKEN`.

## 2. Environment variables (hPanel)

hPanel → your Node.js app → **Environment variables**. Keep `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, and add:

| Name | Value |
|---|---|
| `WA_TOKEN` | permanent System User token |
| `WA_PHONE_ID` | phone number ID |
| `WA_WABA_ID` | WhatsApp Business Account ID |
| `WA_VERIFY_TOKEN` | your random verify string |
| `WA_APP_SECRET` | app secret |
| `WA_DISPLAY_NUMBER` | e.g. `919566188816` |
| `WA_CATALOG_ID` | *(optional, step 4)* |
| `CATALOG_THUMBNAIL_SKU` | *(optional)* dish id shown on the catalog button, e.g. `midnight-keema-dosa-mutton` |
| `DELIVERY_CHARGE` | e.g. `30` (whole rupees; `0` for free) |
| `ENABLE_COD` | `true` |
| `SITE_URL` | `https://ame.nextaiq.in` |
| `BUSINESS_NAME` | `Alwarpet Midnight Express` |
| `GRAPH_VERSION` | `v25.0` (default) |
| `ADMIN_KEY` | *(optional)* 24+ random characters, for the admin API |

Saving redeploys the app. **Admin → WhatsApp** shows ✓/✗ for each setting (never the values).

## 3. Connect the webhook

App dashboard → **WhatsApp → Configuration → Webhook**:
- Callback URL: `https://ame.nextaiq.in/api/whatsapp/webhook`
- Verify token: the same `WA_VERIFY_TOKEN`
- **Verify and save**, then subscribe to the **messages** field.

Send "hi" to the number from your phone; the bot should answer within a few seconds.

## 4. Product catalog (optional, recommended)

With a catalog, *View menu* opens WhatsApp's native catalog: customers tap dishes into a cart and send it. Without one, the bot uses lists, which also work.

1. **Commerce Manager → Create catalog → Online products**, and note its ID → `WA_CATALOG_ID`.
2. **WhatsApp Manager → Catalog** → connect the catalog to the phone number; turn on *Show catalog* and *Cart*.
3. Give the System User access to the catalog.
4. **Admin → WhatsApp → Sync menu to WhatsApp catalog**. Each dish's id is its SKU. Dishes without a photo use the logo; hidden or sold-out dishes are marked out of stock.

After that, saving or deleting a dish in the admin syncs it automatically, and stock changes from orders are pushed too. Meta reviews new items, which can take a while.

## 5. Daily use

- **Admin → Orders**: WhatsApp orders show as confirmed (COD). Move them to *Shipped* (add a tracking link if you have one) and *Delivered*; the customer is messaged each time.
- **Admin → WhatsApp**: chats where the customer asked for *help* are at the top. Reply there, then *Mark handled* so the bot takes over again.

**24-hour rule.** WhatsApp only allows free-form messages within 24 hours of the customer's last message. Status updates and staff replies after that need a Meta-approved *template*, which isn't set up yet. Failed sends are shown in the chat log as "[not sent: …]".

## Admin API (optional)

With `ADMIN_KEY` set, scripts can call:

```bash
curl -X POST https://ame.nextaiq.in/api/admin/whatsapp/catalog-sync -H "x-admin-key: $ADMIN_KEY"
curl https://ame.nextaiq.in/api/admin/whatsapp/conversations -H "x-admin-key: $ADMIN_KEY"
```

A signed-in admin's browser can call them too.

## Testing without WhatsApp

```bash
npm run build
node --env-file=.env.local scripts/test-whatsapp.mjs
```

This starts a fake Graph API and the app, plays a full conversation (security, menu, cart, address, COD order, duplicates, stock, catalog cart, help, statuses, links, admin API) against a throwaway Supabase business, and then deletes the test data.

## Several restaurants (later)

Every table has `business_id`, and customers and orders keep `phone_number_id`, so more client numbers can be added later. Today one deployment serves one business from env vars; the next step would be a `wa_accounts` table with per-client encrypted tokens.

## Security

- Every webhook POST is checked against `X-Hub-Signature-256` with `WA_APP_SECRET`; unsigned or wrongly signed calls get 401.
- Tokens and secrets come only from environment variables and are never logged or shown.
- Retried webhooks are de-duplicated by message id.
- Prices, availability and stock are always taken from our database, never from the WhatsApp cart.
