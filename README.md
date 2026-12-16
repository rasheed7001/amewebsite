# Alwarpet Midnight Express — website

Next.js (App Router) + React + TypeScript site built from `Restaurant App UI Design.html`
and `Alwarpet Midnight Express — App & Website Design.md`.

| Route | Page |
| --- | --- |
| `/` | Homepage |
| `/order` | Order online: categories, menu, running order total |
| `/checkout` | Checkout and "Order received" confirmation |
| `/admin` | Admin: analytics, menu & prices, offers & banners, orders |
| `POST /api/orders` | Validates and re-prices the order on the server, saves it, returns an order number |
| `POST /api/track` | Records anonymous site interactions |

```bash
npm install
cp .env.example .env.local   # then set ADMIN_PASSWORD and SESSION_SECRET
npm run dev                  # http://localhost:3000  ·  admin: /admin
npm run build && npm start
```

Needs **Node 22.13 or newer** (it uses Node's built-in SQLite).

## Admin (`/admin`)

Sign in with `ADMIN_PASSWORD`.

- **Analytics:** visitors, orders, conversion, the ordering funnel, traffic sources, UTM campaigns, most-added dishes, offer-banner views and clicks, button clicks, devices.
- **Menu & prices:** edit name, price, photo, category, veg/egg/non-veg, description; hide a dish; choose which dishes appear on the homepage; manage categories.
- **Offers & banners:** the auto-rotating banner at the top of the homepage. Each slide has an image, headline, details, button and optional start/end dates.
- **Orders:** every order placed on the website.

## Data and hosting

Everything the admin changes, plus orders and analytics, is stored in `data/app.db` (SQLite), and uploaded images in `data/uploads/`. **Back up the `data/` folder.** It is created automatically, with the starting menu, on first run.

In production `DATA_DIR` is required and must be **outside the app folder**; the site refuses to start without it rather than lose data on the next deploy.

## Deploying on Hostinger (Node.js Web App)

1. hPanel → **Websites → Add website → Node.js web app** → connect GitHub → pick this repo, branch `main`.
2. Build settings: Framework **Next.js**, Node.js **22** (or 24), Package manager **npm**, Build command `build`, Output directory `.next`.
3. Environment variables (Hostinger pre-fills the keys from `.env.example`):
   - `ADMIN_PASSWORD`: your admin password
   - `SESSION_SECRET`: a random 32+ character string (`openssl rand -base64 48`)
   - `DATA_DIR`: `/home/<your-hostinger-username>/ame-data`. Hostinger replaces `domains/<domain>/hbuilds/` on every deploy, so never point this inside it.
4. **Deploy.** Afterwards, every `git push` to `main` redeploys automatically.
5. Open `https://<your-domain>/admin`, sign in, and replace the placeholder content.
6. Back up `DATA_DIR` regularly (for example by downloading it over FTP/File Manager).

Serverless hosts such as Vercel don't keep files between requests; there you would need a hosted database and image storage instead.

## Analytics

First-party and anonymous: a random visitor ID in the browser, with no names, phone numbers or IP addresses recorded, and the admin's own visits excluded. Clicks are recorded from any element with `data-track="<event>"`; the event types are listed in `src/lib/events.ts`.

## Where to change things

- **Restaurant facts, links, placeholders** (`[YEAR]`, `[DELIVERY AREA]`, `[FEE]`, Swiggy/Zomato links, map, story): `src/lib/site.ts`
- **Dishes, prices, photos, categories, offers**: in the admin (the starting menu, from the printed menu card, is in `src/lib/menuData.ts`)
- **GST rate, delivery modes, time slots, validation**: `src/lib/order.ts`
- **Where orders go**: `deliverToKitchen()` in `src/app/api/orders/route.ts` (it only logs to the console for now)
- **Colours and shared styles**: `src/app/globals.css`

The cart is kept in the browser's localStorage, so it survives page changes and reloads.
