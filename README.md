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
cp .env.example .env.local   # then set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
node --env-file=.env.local scripts/create-admin.mjs   # first admin account
npm run dev                  # http://localhost:3000  ·  admin: /admin
npm run build && npm start
```

Needs **Node 22.13 or newer**.

## Admin (`/admin`)

Sign in with your admin email and password. Accounts are stored in Supabase; owners add or remove admins under **Team & password**.

- **Analytics:** visitors, orders, conversion, the ordering funnel, traffic sources, UTM campaigns, most-added dishes, offer-banner views and clicks, button clicks, devices.
- **Menu & prices:** edit name, price, photo, category, veg/egg/non-veg, description; hide a dish; choose which dishes appear on the homepage; manage categories.
- **Offers & banners:** the auto-rotating banner at the top of the homepage. Each slide has an image, headline, details, button and optional start/end dates.
- **Orders:** website and WhatsApp orders; filter by status/channel, update status and tracking link.
- **Team & password:** change your password; owners add, turn off or remove admins.

## Data and hosting

Everything is stored in **Supabase**: menu, banners, orders, analytics and admin accounts in Postgres, images in the public `media` Storage bucket. The server connects with the service-role key; row level security is on with no policies, so the public key can read nothing.

Set up a new Supabase project by running, in order, in the SQL Editor:
`supabase/migrations/0001_init.sql`, then `supabase/migrations/0002_admin_users.sql`.
Then load the menu (`node --env-file=.env.local scripts/import-to-supabase.mjs --seed`) and create an admin (`scripts/create-admin.mjs`).

## Deploying on Hostinger (Node.js Web App)

1. hPanel → **Websites → Add website → Node.js web app** → connect GitHub → pick this repo, branch `main`.
2. Build settings: Framework **Next.js**, Node.js **22** (or 24), Package manager **npm**, Build command `build`, Output directory `.next`.
3. Environment variables (Hostinger pre-fills the keys from `.env.example`):
   - `SUPABASE_URL`: your Supabase project URL
   - `SUPABASE_SERVICE_ROLE_KEY`: the project's secret (service role) key. Server only, never share it.
4. **Deploy.** Afterwards, every `git push` to `main` redeploys automatically.
5. Open `https://<your-domain>/admin` and sign in with the account made by `scripts/create-admin.mjs`.
6. Backups: Supabase backs up the database daily on paid plans; on the free plan, export from the dashboard regularly.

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
