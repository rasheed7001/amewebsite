-- Mini shop (/m/<token>) opened from WhatsApp, and online payment links.
-- Run once in Supabase → SQL Editor. Safe to re-run.

-- Orders placed on the mini shop are tagged source = 'web_whatsapp'.
alter table public.orders drop constraint if exists orders_source_check;
alter table public.orders
  add constraint orders_source_check check (source in ('website', 'whatsapp', 'web_whatsapp'));

-- One-time links sent to a WhatsApp customer. Only a SHA-256 hash of the token
-- is stored; the token itself exists only in the link.
create table if not exists public.wa_links (
  token_hash  text primary key,
  business_id text not null,
  customer_id bigint not null references public.wa_customers (id) on delete cascade,
  expires_at  timestamptz not null,
  used_at     timestamptz,                         -- set when an order is placed with it
  order_id    bigint references public.orders (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists wa_links_customer on public.wa_links (customer_id, expires_at desc);
alter table public.wa_links enable row level security;
