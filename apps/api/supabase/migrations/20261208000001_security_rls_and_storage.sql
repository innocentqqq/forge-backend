-- Migration: Harden Row Level Security on core tables and tighten models storage policies.

-- 1. Tighten Storage bucket policies for 'models': enforce per-user folder prefix
-- and remove the `owner is null` bypass that allowed cross-user reads/deletes.
drop policy if exists "Allow authenticated uploads to models bucket" on storage.objects;
create policy "Allow authenticated uploads to models bucket"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'models'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Allow users to read own model files" on storage.objects;
create policy "Allow users to read own model files"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'models'
    and (
      auth.uid() = owner
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

drop policy if exists "Allow users to delete own model files" on storage.objects;
create policy "Allow users to delete own model files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'models'
    and (
      auth.uid() = owner
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- 2. Enable RLS on core tables that previously lacked it.
alter table if exists public.orders enable row level security;
alter table if exists public.order_status_events enable row level security;
alter table if exists public.printers enable row level security;
alter table if exists public.model_files enable row level security;
alter table if exists public.pricing_rules enable row level security;

-- Orders: only the customer or the owning provider can read their orders.
-- Mutations are performed by the backend API (service_role) after business-rule validation.
drop policy if exists "orders_select_participant" on public.orders;
create policy "orders_select_participant"
  on public.orders for select
  to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1
      from public.printers pr
      join public.providers pv on pv.id = pr.provider_id
      where pr.id = orders.printer_id
        and pv.user_id = auth.uid()
    )
  );

-- Order status events: visible only to participants of the parent order.
drop policy if exists "order_status_events_select_participant" on public.order_status_events;
create policy "order_status_events_select_participant"
  on public.order_status_events for select
  to authenticated
  using (
    exists (
      select 1
      from public.orders o
      left join public.printers pr on pr.id = o.printer_id
      left join public.providers pv on pv.id = pr.provider_id
      where o.id = order_status_events.order_id
        and (o.user_id = auth.uid() or pv.user_id = auth.uid())
    )
  );

-- Printers: owners can manage their own printers; public reads only active printers
-- belonging to active, open providers (or legacy printers without a provider_id).
drop policy if exists "printers_select_public_or_owner" on public.printers;
create policy "printers_select_public_or_owner"
  on public.printers for select
  to anon, authenticated
  using (
    coalesce(is_active, true) = true
    and (
      provider_id is null
      or exists (
        select 1
        from public.providers pv
        where pv.id = printers.provider_id
          and coalesce(pv.status, 'active') = 'active'
          and pv.is_open = true
      )
    )
    or exists (
      select 1
      from public.providers pv
      where pv.id = printers.provider_id
        and pv.user_id = auth.uid()
    )
  );

drop policy if exists "printers_manage_own" on public.printers;
create policy "printers_manage_own"
  on public.printers for all
  to authenticated
  using (
    exists (
      select 1
      from public.providers pv
      where pv.id = printers.provider_id
        and pv.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.providers pv
      where pv.id = printers.provider_id
        and pv.user_id = auth.uid()
    )
  );

-- Legacy model_files: lock down to owner only.
drop policy if exists "model_files_select_own" on public.model_files;
create policy "model_files_select_own"
  on public.model_files for select
  to authenticated
  using (auth.uid() = user_id);

-- Legacy pricing_rules: read-only for authenticated users.
drop policy if exists "pricing_rules_select_authenticated" on public.pricing_rules;
create policy "pricing_rules_select_authenticated"
  on public.pricing_rules for select
  to authenticated
  using (true);

-- 3. Ensure orders.updated_at stays fresh automatically on updates.
create or replace function public.set_orders_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row
  execute function public.set_orders_updated_at();
