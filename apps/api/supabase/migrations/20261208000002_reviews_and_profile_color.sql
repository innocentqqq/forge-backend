-- Migration: Add server-backed provider reviews and profile preferred color.

-- 1. Persist customer's default preferred filament color on profiles.
alter table if exists public.profiles
  add column if not exists preferred_color text;

-- 2. Provider reviews (one verified review per picked-up / completed order).
create table if not exists public.provider_reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  provider_id uuid not null references public.providers (id) on delete cascade,
  customer_id uuid not null references auth.users (id) on delete cascade,
  rating smallint not null check (rating >= 1 and rating <= 5),
  comment text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_provider_reviews_provider_id
  on public.provider_reviews (provider_id, created_at desc);

create index if not exists idx_provider_reviews_customer_id
  on public.provider_reviews (customer_id);

alter table public.provider_reviews enable row level security;

drop policy if exists "provider_reviews_select_public" on public.provider_reviews;
create policy "provider_reviews_select_public"
  on public.provider_reviews for select
  to anon, authenticated
  using (true);

drop policy if exists "provider_reviews_insert_own" on public.provider_reviews;
create policy "provider_reviews_insert_own"
  on public.provider_reviews for insert
  to authenticated
  with check (auth.uid() = customer_id);

grant select on public.provider_reviews to anon, authenticated;
grant insert on public.provider_reviews to authenticated;
