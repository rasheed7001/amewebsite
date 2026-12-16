-- Admin accounts and sessions, stored in the database instead of env vars.
-- Run once in Supabase → SQL Editor. Safe to re-run.

create table if not exists public.admin_users (
  id            bigint generated always as identity primary key,
  business_id   text not null,
  email         text not null check (email = lower(email)),
  name          text not null default '',
  password_hash text not null,                       -- scrypt$N$r$p$salt$hash (never the password)
  role          text not null default 'staff' check (role in ('owner', 'staff')),
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  last_login_at timestamptz,
  unique (business_id, email)
);

create table if not exists public.admin_sessions (
  token_hash text primary key,                       -- sha256 of the cookie token
  admin_id   bigint not null references public.admin_users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists admin_sessions_admin   on public.admin_sessions (admin_id);
create index if not exists admin_sessions_expires on public.admin_sessions (expires_at);

alter table public.admin_users    enable row level security;
alter table public.admin_sessions enable row level security;
