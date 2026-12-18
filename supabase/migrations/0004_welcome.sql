-- One clear welcome message in the WhatsApp bot.
-- Run once in Supabase → SQL Editor. Safe to re-run.

-- When the bot last sent the "Order Now" welcome, so a second "hi" within
-- 30 minutes gets a short reminder instead of another welcome.
alter table public.wa_customers add column if not exists last_welcome_at timestamptz;

-- Shop links are derived from this nonce and a server secret (LINK_SECRET), so a
-- still-valid link can be sent again. The database alone can't rebuild a link:
-- it holds only the nonce and a SHA-256 hash of the link token.
alter table public.wa_links add column if not exists nonce text;
