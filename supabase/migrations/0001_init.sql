-- Alwarpet Midnight Express — initial Supabase schema.
-- Run once in Supabase → SQL Editor (or `supabase db push`). Safe to re-run.
--
-- Every table carries business_id so the same database can later serve several
-- client businesses (Tech Provider). The app only ever connects with the
-- service_role key on the server; row level security is enabled with NO policies,
-- so the public anon key can read or write nothing.

-- ───────────────────────── Menu ─────────────────────────

create table if not exists public.categories (
  business_id text not null,
  id          text not null,
  label       text not null,
  sort        integer not null default 0,
  primary key (business_id, id)
);

create table if not exists public.dishes (
  business_id text not null,
  id          text not null,                      -- also the SKU / Meta retailer_id
  name        text not null,
  category    text,
  diet        text not null check (diet in ('veg', 'egg', 'non')),
  price       integer check (price >= 0),          -- whole rupees; null = not priced yet
  description text not null default '',
  image       text,                                -- public image URL
  available   boolean not null default true,
  featured    boolean not null default false,
  sort        integer not null default 0,
  stock       integer check (stock >= 0),          -- null = unlimited
  updated_at  timestamptz not null default now(),
  primary key (business_id, id),
  foreign key (business_id, category) references public.categories (business_id, id)
    on delete set null (category)
);

create table if not exists public.banners (
  id          bigint generated always as identity primary key,
  business_id text not null,
  title       text not null,
  subtitle    text not null default '',
  image       text,
  cta_label   text not null default '',
  cta_href    text not null default '',
  active      boolean not null default true,
  starts_on   date,
  ends_on     date,
  sort        integer not null default 0
);

-- ─────────────────── WhatsApp customers ───────────────────

create table if not exists public.wa_customers (
  id              bigint generated always as identity primary key,
  business_id     text not null,
  phone_number_id text not null,                  -- which WhatsApp number they talk to
  wa_id           text not null,                  -- customer's WhatsApp number
  name            text,
  state           text not null default 'idle',   -- conversation step
  state_data      jsonb not null default '{}'::jsonb,
  saved_address   text,
  saved_location  jsonb,
  needs_human     boolean not null default false,
  last_inbound_at timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (phone_number_id, wa_id)
);

-- ───────────────────────── Orders ─────────────────────────

create table if not exists public.orders (
  id               bigint generated always as identity primary key,
  business_id      text not null,
  number           text,                          -- e.g. MX-00042 (set by create_order)
  source           text not null default 'website' check (source in ('website', 'whatsapp')),
  status           text not null default 'pending'
                   check (status in ('pending', 'confirmed', 'shipped', 'delivered', 'cancelled')),
  name             text not null default '',
  phone            text not null default '',
  mode             text not null default 'delivery',          -- delivery | pickup | car
  payment          text,                                      -- cash | upi | online | cod
  payment_status   text not null default 'unpaid'
                   check (payment_status in ('unpaid', 'pending', 'paid', 'failed', 'refunded')),
  subtotal         integer not null default 0,
  tax              integer not null default 0,
  delivery_charge  integer not null default 0,
  total            integer not null default 0,
  address          text,
  details          jsonb not null default '{}'::jsonb,        -- time, note, car, location…
  customer_id      bigint references public.wa_customers (id) on delete set null,
  phone_number_id  text,
  payment_link_id  text,
  payment_link_url text,
  tracking_url     text,
  stock_reduced    boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (business_id, number)
);

create table if not exists public.order_items (
  id         bigint generated always as identity primary key,
  order_id   bigint not null references public.orders (id) on delete cascade,
  dish_id    text not null,                       -- snapshot: no FK, so menu edits never break old orders
  name       text not null,
  unit_price integer not null,
  qty        integer not null check (qty > 0),
  line_total integer not null
);

-- ─────────────────── WhatsApp messages ───────────────────

create table if not exists public.wa_processed_messages (
  message_id      text primary key,
  phone_number_id text,
  received_at     timestamptz not null default now()
);

create table if not exists public.wa_message_statuses (
  id              bigint generated always as identity primary key,
  message_id      text not null,
  phone_number_id text,
  recipient_id    text,
  status          text not null,                  -- sent | delivered | read | failed
  error_code      integer,
  error_title     text,
  error_details   text,
  ts              timestamptz,
  received_at     timestamptz not null default now()
);

-- Conversation log, so staff can see context before replying.
create table if not exists public.wa_messages (
  id            bigint generated always as identity primary key,
  business_id   text not null,
  customer_id   bigint references public.wa_customers (id) on delete cascade,
  direction     text not null check (direction in ('in', 'out')),
  type          text not null,
  body          text,
  wa_message_id text,
  created_at    timestamptz not null default now()
);

-- ─────────────────────── Analytics ───────────────────────

create table if not exists public.events (
  id           bigint generated always as identity primary key,
  business_id  text not null,
  ts           timestamptz not null default now(),
  type         text not null,
  path         text,
  target       text,
  value        integer,
  visitor      text not null,
  session      text not null,
  referrer     text,
  utm_source   text,
  utm_medium   text,
  utm_campaign text,
  device       text
);

-- ───────────────────────── Indexes ─────────────────────────

create index if not exists events_biz_ts        on public.events (business_id, ts);
create index if not exists events_biz_type_ts   on public.events (business_id, type, ts);
create index if not exists orders_biz_created   on public.orders (business_id, created_at desc);
create index if not exists orders_biz_status    on public.orders (business_id, status);
create index if not exists orders_customer      on public.orders (customer_id, created_at desc);
create index if not exists orders_payment_link  on public.orders (payment_link_id);
create index if not exists order_items_order    on public.order_items (order_id);
create index if not exists wa_status_message    on public.wa_message_statuses (message_id);
create index if not exists wa_messages_customer on public.wa_messages (customer_id, created_at);
create index if not exists wa_customers_human   on public.wa_customers (business_id, needs_human);
create index if not exists banners_biz          on public.banners (business_id, sort);

-- ───────────────── Lock tables to the server ─────────────────

alter table public.categories            enable row level security;
alter table public.dishes                enable row level security;
alter table public.banners               enable row level security;
alter table public.wa_customers          enable row level security;
alter table public.orders                enable row level security;
alter table public.order_items           enable row level security;
alter table public.wa_processed_messages enable row level security;
alter table public.wa_message_statuses   enable row level security;
alter table public.wa_messages           enable row level security;
alter table public.events                enable row level security;

-- ───────────────────── Order functions ─────────────────────

-- Creates an order and its items in one transaction. Prices, availability and
-- stock are always read from `dishes` — never trusted from the caller.
-- p: { business_id, source, name, phone, mode, payment, address, details,
--      customer_id, phone_number_id, delivery_charge, tax_rate, number_prefix,
--      items: [{ dish_id, qty }] }
-- Returns { order, items, skipped: [{ dish_id, name, reason }] }; order is null
-- when nothing could be ordered.
create or replace function public.create_order(p jsonb)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_business text := p->>'business_id';
  v_sub      integer := 0;
  v_lines    jsonb := '[]'::jsonb;
  v_skipped  jsonb := '[]'::jsonb;
  v_order    public.orders;
  it         record;
  d          public.dishes;
begin
  if v_business is null then raise exception 'business_id is required'; end if;

  for it in
    select x->>'dish_id' as dish_id, (x->>'qty')::integer as qty
    from jsonb_array_elements(coalesce(p->'items', '[]'::jsonb)) as x
  loop
    select * into d from public.dishes where business_id = v_business and id = it.dish_id;
    if not found then
      v_skipped := v_skipped || jsonb_build_object('dish_id', it.dish_id, 'name', it.dish_id, 'reason', 'not on the menu');
    elsif it.qty is null or it.qty < 1 or it.qty > 50 then
      v_skipped := v_skipped || jsonb_build_object('dish_id', d.id, 'name', d.name, 'reason', 'invalid quantity');
    elsif not d.available or d.price is null or d.category is null then
      v_skipped := v_skipped || jsonb_build_object('dish_id', d.id, 'name', d.name, 'reason', 'not available right now');
    elsif d.stock is not null and d.stock < it.qty then
      v_skipped := v_skipped || jsonb_build_object('dish_id', d.id, 'name', d.name,
        'reason', case when d.stock = 0 then 'sold out' else 'only ' || d.stock || ' left' end);
    else
      v_lines := v_lines || jsonb_build_object('dish_id', d.id, 'name', d.name, 'unit_price', d.price,
        'qty', it.qty, 'line_total', d.price * it.qty);
      v_sub := v_sub + d.price * it.qty;
    end if;
  end loop;

  if jsonb_array_length(v_lines) = 0 then
    return jsonb_build_object('order', null, 'items', v_lines, 'skipped', v_skipped);
  end if;

  insert into public.orders (business_id, source, status, name, phone, mode, payment, payment_status,
    subtotal, tax, delivery_charge, total, address, details, customer_id, phone_number_id)
  values (
    v_business,
    coalesce(p->>'source', 'website'),
    'pending',
    coalesce(p->>'name', ''),
    coalesce(p->>'phone', ''),
    coalesce(p->>'mode', 'delivery'),
    p->>'payment',
    'unpaid',
    v_sub,
    round(v_sub * coalesce((p->>'tax_rate')::numeric, 0))::integer,
    coalesce((p->>'delivery_charge')::integer, 0),
    v_sub + round(v_sub * coalesce((p->>'tax_rate')::numeric, 0))::integer + coalesce((p->>'delivery_charge')::integer, 0),
    p->>'address',
    coalesce(p->'details', '{}'::jsonb),
    (p->>'customer_id')::bigint,
    p->>'phone_number_id'
  )
  returning * into v_order;

  update public.orders
     set number = coalesce(p->>'number_prefix', 'MX') || '-' || lpad(v_order.id::text, 5, '0')
   where id = v_order.id
  returning * into v_order;

  insert into public.order_items (order_id, dish_id, name, unit_price, qty, line_total)
  select v_order.id, l->>'dish_id', l->>'name', (l->>'unit_price')::integer, (l->>'qty')::integer, (l->>'line_total')::integer
  from jsonb_array_elements(v_lines) as l;

  return jsonb_build_object('order', to_jsonb(v_order), 'items', v_lines, 'skipped', v_skipped);
end;
$$;

-- Confirms an order and reduces stock exactly once (safe to call repeatedly,
-- e.g. when Razorpay retries its webhook).
create or replace function public.confirm_order(p_order_id bigint, p_payment_status text default null)
returns public.orders
language plpgsql
set search_path = public
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order % not found', p_order_id; end if;

  if not o.stock_reduced then
    update public.dishes as dd
       set stock = greatest(dd.stock - i.qty, 0), updated_at = now()
      from (select dish_id, sum(qty) as qty from public.order_items where order_id = p_order_id group by dish_id) as i
     where dd.business_id = o.business_id and dd.id = i.dish_id and dd.stock is not null;
  end if;

  update public.orders
     set stock_reduced  = true,
         status         = case when status = 'pending' then 'confirmed' else status end,
         payment_status = coalesce(p_payment_status, payment_status),
         updated_at     = now()
   where id = p_order_id
  returning * into o;
  return o;
end;
$$;

-- ─────────────────── Analytics report ───────────────────

create or replace function public._analytics_kpis(p_business text, p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'visitors',  (select count(distinct visitor) from events where business_id = p_business and ts >= p_from and ts < p_to),
    'sessions',  (select count(distinct session) from events where business_id = p_business and ts >= p_from and ts < p_to),
    'pageViews', (select count(*) from events where business_id = p_business and ts >= p_from and ts < p_to and type = 'page_view'),
    'converted', (select count(distinct session) from events where business_id = p_business and ts >= p_from and ts < p_to and type = 'order_placed'),
    'orders',    (select count(*) from orders where business_id = p_business and created_at >= p_from and created_at < p_to and status <> 'cancelled'),
    'revenue',   (select coalesce(sum(total), 0) from orders where business_id = p_business and created_at >= p_from and created_at < p_to and status <> 'cancelled')
  );
$$;

-- Everything the admin Analytics page shows, in one call. Days are India time.
create or replace function public.analytics_report(p_business text, p_days integer)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_from  timestamptz := ((v_today - (p_days - 1))::timestamp at time zone 'Asia/Kolkata');
  v_prev  timestamptz := ((v_today - (2 * p_days - 1))::timestamp at time zone 'Asia/Kolkata');
begin
  return jsonb_build_object(
    'current',  _analytics_kpis(p_business, v_from, now() + interval '1 minute'),
    'previous', _analytics_kpis(p_business, v_prev, v_from),

    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'day', g.day, 'visitors', coalesce(v.n, 0), 'orders', coalesce(o.n, 0), 'revenue', coalesce(o.rev, 0)
             ) order by g.day), '[]'::jsonb)
      from (select v_today - i as day from generate_series(0, p_days - 1) as i) g
      left join (select (ts at time zone 'Asia/Kolkata')::date as day, count(distinct visitor) as n
                   from events where business_id = p_business and ts >= v_from group by 1) v on v.day = g.day
      left join (select (created_at at time zone 'Asia/Kolkata')::date as day, count(*) as n, sum(total) as rev
                   from orders where business_id = p_business and created_at >= v_from and status <> 'cancelled'
                  group by 1) o on o.day = g.day
    ),

    'funnel', (
      select jsonb_build_object(
        'visits',   count(distinct session),
        'menu',     count(distinct session) filter (where type = 'page_view' and path = '/order'),
        'added',    count(distinct session) filter (where type = 'add_to_cart'),
        'checkout', count(distinct session) filter (where type = 'checkout_start' or (type = 'page_view' and path = '/checkout')),
        'ordered',  count(distinct session) filter (where type = 'order_placed'))
      from events where business_id = p_business and ts >= v_from
    ),

    'sources', (
      select coalesce(jsonb_agg(jsonb_build_object('src', src, 'visits', visits, 'orders', ordered) order by visits desc), '[]'::jsonb)
      from (
        select src, count(*) as visits, count(*) filter (where ordered) as ordered
        from (select session, coalesce(max(utm_source), max(referrer), 'direct') as src, bool_or(type = 'order_placed') as ordered
                from events where business_id = p_business and ts >= v_from group by session) s
        group by src order by visits desc limit 12
      ) t
    ),

    'campaigns', (
      select coalesce(jsonb_agg(c order by (c->>'visits')::int desc), '[]'::jsonb)
      from (
        select jsonb_build_object('campaign', utm_campaign, 'source', max(utm_source), 'medium', max(utm_medium),
                 'visits', count(distinct session),
                 'orders', count(distinct session) filter (where type = 'order_placed')) as c
        from events where business_id = p_business and ts >= v_from and utm_campaign is not null
        group by utm_campaign order by count(distinct session) desc limit 20
      ) t
    ),

    'dishes', (
      select coalesce(jsonb_agg(jsonb_build_object('label', target, 'value', n) order by n desc), '[]'::jsonb)
      from (select target, count(*) as n from events
             where business_id = p_business and ts >= v_from and type = 'add_to_cart' and target is not null
             group by target order by n desc limit 10) t
    ),

    'clicks', (
      select coalesce(jsonb_agg(jsonb_build_object('type', type, 'target', target, 'n', n) order by n desc), '[]'::jsonb)
      from (select type, target, count(*) as n from events
             where business_id = p_business and ts >= v_from
               and type in ('cta_order', 'delivery_app', 'directions', 'call', 'social', 'banner_click', 'whatsapp')
             group by type, target) t
    ),

    'banners', (
      select coalesce(jsonb_agg(jsonb_build_object('target', target, 'views', views, 'clicks', clicks) order by views desc), '[]'::jsonb)
      from (select target, count(*) filter (where type = 'banner_view') as views, count(*) filter (where type = 'banner_click') as clicks
              from events where business_id = p_business and ts >= v_from and type in ('banner_view', 'banner_click')
             group by target) t
    ),

    'devices', (
      select coalesce(jsonb_agg(jsonb_build_object('label', coalesce(device, 'unknown'), 'value', n) order by n desc), '[]'::jsonb)
      from (select device, count(distinct session) as n from events
             where business_id = p_business and ts >= v_from group by device) t
    ),

    'pages', (
      select coalesce(jsonb_agg(jsonb_build_object('label', coalesce(path, '/'), 'value', n) order by n desc), '[]'::jsonb)
      from (select path, count(*) as n from events
             where business_id = p_business and ts >= v_from and type = 'page_view'
             group by path order by n desc limit 8) t
    ),

    'bySource', (
      select coalesce(jsonb_agg(jsonb_build_object('label', source, 'orders', n, 'revenue', rev)), '[]'::jsonb)
      from (select source, count(*) as n, sum(total) as rev from orders
             where business_id = p_business and created_at >= v_from and status <> 'cancelled' group by source) t
    )
  );
end;
$$;

-- Only the server (service_role) may call these.
revoke all on function public.create_order(jsonb)                                   from public, anon, authenticated;
revoke all on function public.confirm_order(bigint, text)                           from public, anon, authenticated;
revoke all on function public._analytics_kpis(text, timestamptz, timestamptz)       from public, anon, authenticated;
revoke all on function public.analytics_report(text, integer)                       from public, anon, authenticated;
grant execute on function public.create_order(jsonb)                                to service_role;
grant execute on function public.confirm_order(bigint, text)                        to service_role;
grant execute on function public._analytics_kpis(text, timestamptz, timestamptz)    to service_role;
grant execute on function public.analytics_report(text, integer)                    to service_role;

-- ─────────────────── Image storage ───────────────────
-- Public bucket for dish and banner photos (public URLs are needed by the website
-- and by Meta's catalog). Uploads happen only from the server with service_role.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
