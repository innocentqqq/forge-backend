-- Row-level security hardening.
--
-- Principle: the app reads its own data, but every WRITE goes through the API /
-- Edge Function, which uses the service role (bypasses RLS) and enforces the
-- business rules (ownership, status machine, pricing). The mobile app only reads
-- `profiles` directly (stale-session check), so none of this changes app behaviour.
--
-- Fixes:
-- 1. orders, order_status_events, printers, pricing_rules, model_files had RLS
--    disabled: anyone with the public anon key could read AND write them.
-- 2. providers/profiles insert+update policies let a user set their own
--    providers.is_verified (or create a pre-verified provider).
-- 3. models insert/update policies let a user rewrite their own model's
--    volume_cm3 / bounding_box, which pricing, provider search and order
--    creation trust — i.e. set their own price.
-- 4. storage "models" policies allowed reading/deleting any object with
--    owner IS NULL (signed-URL uploads) and uploading to any path.
-- 5. orders.user_id had no foreign key.

-- ------------------------------------------------------------ 1. open tables
alter table public.printers enable row level security;
drop policy if exists "printers_select_all" on public.printers;
create policy "printers_select_all"
  on public.printers for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.printers from anon, authenticated;

alter table public.pricing_rules enable row level security;
drop policy if exists "pricing_rules_select_all" on public.pricing_rules;
create policy "pricing_rules_select_all"
  on public.pricing_rules for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.pricing_rules from anon, authenticated;

alter table public.orders enable row level security;
drop policy if exists "orders_select_own" on public.orders;
create policy "orders_select_own"
  on public.orders for select to authenticated using (auth.uid() = user_id);
-- The provider that owns the printer may read orders placed on it (also keeps the
-- existing order_messages participant policy working for providers).
drop policy if exists "orders_select_provider" on public.orders;
create policy "orders_select_provider"
  on public.orders for select to authenticated
  using (
    exists (
      select 1
      from public.printers pr
      join public.providers p on p.id = pr.provider_id
      where pr.id = orders.printer_id and p.user_id = auth.uid()
    )
  );
revoke insert, update, delete, truncate on public.orders from anon, authenticated;
revoke select on public.orders from anon;

alter table public.order_status_events enable row level security;
drop policy if exists "order_status_events_select_own" on public.order_status_events;
create policy "order_status_events_select_own"
  on public.order_status_events for select to authenticated
  using (
    -- Evaluated with the caller's rights, so this sees exactly the orders the
    -- caller may read (own orders, or orders on their printers).
    exists (select 1 from public.orders o where o.id = order_status_events.order_id)
  );
revoke insert, update, delete, truncate on public.order_status_events from anon, authenticated;
revoke select on public.order_status_events from anon;

alter table public.model_files enable row level security;
drop policy if exists "model_files_select_own" on public.model_files;
create policy "model_files_select_own"
  on public.model_files for select to authenticated using (auth.uid() = user_id);
revoke insert, update, delete, truncate on public.model_files from anon, authenticated;
revoke select on public.model_files from anon;

-- ------------------------------------- 2. providers / profiles: read own only
drop policy if exists "providers_insert_own" on public.providers;
drop policy if exists "providers_update_own" on public.providers;
revoke insert, update, delete, truncate on public.providers from anon, authenticated;
revoke select on public.providers from anon;

drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
revoke insert, update, delete, truncate on public.profiles from anon, authenticated;
revoke select on public.profiles from anon;

-- ------------------------------------- 3. models + provider-owned tables: API-only writes
drop policy if exists "models_insert_own" on public.models;
drop policy if exists "models_update_own" on public.models;
drop policy if exists "models_delete_own" on public.models;
revoke insert, update, delete, truncate on public.models from anon, authenticated;

drop policy if exists "provider_private_insert_own" on public.provider_private;
drop policy if exists "provider_private_update_own" on public.provider_private;
revoke insert, update, delete, truncate on public.provider_private from anon, authenticated;

drop policy if exists "provider_agreements_insert_own" on public.provider_agreements;
drop policy if exists "provider_agreements_update_own" on public.provider_agreements;
revoke insert, update, delete, truncate on public.provider_agreements from anon, authenticated;

drop policy if exists "printer_materials_insert_own" on public.printer_materials;
drop policy if exists "printer_materials_update_own" on public.printer_materials;
drop policy if exists "printer_materials_delete_own" on public.printer_materials;
revoke insert, update, delete, truncate on public.printer_materials from anon, authenticated;

drop policy if exists "order_messages_insert_participants" on public.order_messages;
revoke insert, update, delete, truncate on public.order_messages from anon, authenticated;

-- ------------------------------------------------- 4. storage: own folder only
-- Uploads use signed URLs issued by the API for `<userId>/<uuid>-<name>`; those
-- do not need an insert policy. Clients may only read objects in their own folder.
drop policy if exists "Allow authenticated uploads to models bucket" on storage.objects;
drop policy if exists "Allow users to read own model files" on storage.objects;
drop policy if exists "Allow users to delete own model files" on storage.objects;
drop policy if exists "models_read_own_folder" on storage.objects;
create policy "models_read_own_folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'models' and (storage.foldername(name))[1] = auth.uid()::text);

-- ------------------------------------------------------------ 5. foreign key
-- NOT VALID: enforced for new rows only, so legacy rows cannot block the migration.
-- Check for orphans, then validate:
--   select id from public.orders o where o.user_id is not null
--     and not exists (select 1 from auth.users u where u.id = o.user_id);
--   alter table public.orders validate constraint orders_user_id_fkey;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'orders_user_id_fkey') then
    alter table public.orders
      add constraint orders_user_id_fkey
      foreign key (user_id) references auth.users (id) on delete set null
      not valid;
  end if;
end
$$;
