-- Migration: Enable Supabase Realtime for orders & order_messages, add order completion
-- proof photo column, and add device push-token storage.

-- 1. Add orders and order_messages to the supabase_realtime publication (idempotent).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.orders;
    exception
      when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.order_messages;
    exception
      when duplicate_object then null;
    end;
  end if;
end $$;

-- 2. Optional completion proof photo URL on orders.
alter table if exists public.orders
  add column if not exists completion_photo_url text;

-- 3. Expo push notification device tokens (per-user, strict RLS).
create table if not exists public.expo_push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('ios', 'android', 'web')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_expo_push_tokens_user_id
  on public.expo_push_tokens (user_id);

alter table public.expo_push_tokens enable row level security;

drop policy if exists "expo_push_tokens_select_own" on public.expo_push_tokens;
create policy "expo_push_tokens_select_own"
  on public.expo_push_tokens for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "expo_push_tokens_insert_own" on public.expo_push_tokens;
create policy "expo_push_tokens_insert_own"
  on public.expo_push_tokens for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "expo_push_tokens_delete_own" on public.expo_push_tokens;
create policy "expo_push_tokens_delete_own"
  on public.expo_push_tokens for delete
  to authenticated
  using (auth.uid() = user_id);

grant select, insert, delete on public.expo_push_tokens to authenticated;
