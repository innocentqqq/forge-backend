// Row-level security checks for every Forge migration, run in-process on PGlite
// (real Postgres compiled to WASM) with a minimal Supabase shim. No Docker needed.
//
//   npm run test:rls -w @forge/api
//
// Applies all migrations except the hardening one, seeds data, records the holes
// that existed BEFORE, applies the hardening migration, then checks what anon,
// customers, providers, strangers and the service role (the API) can do.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const migrationsDir = fileURLToPath(new URL('../migrations', import.meta.url));
const HARDENING = '20261204000000_rls_hardening.sql';
const db = new PGlite();

const ALICE = '11111111-1111-4111-8111-111111111111'; // customer
const BOB = '22222222-2222-4222-8222-222222222222'; // provider
const EVE = '33333333-3333-4333-8333-333333333333'; // stranger
const PROVIDER = '44444444-4444-4444-8444-444444444444';
const PRINTER = '55555555-5555-4555-8555-555555555555';
const MODEL = '66666666-6666-4666-8666-666666666666';
const ORDER = '77777777-7777-4777-8777-777777777777';

// ------------------------------------------------- Supabase platform shim
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant anon, authenticated, service_role to current_user;

  create schema auth;
  create table auth.users (
    id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb,
    created_at timestamptz default now()
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

  create schema storage;
  create table storage.buckets (
    id text primary key, name text, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid
  );
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;

  grant usage on schema public, auth, storage to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  grant execute on function storage.foldername(text) to anon, authenticated, service_role;
  grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
  -- Supabase grants full table privileges on public by default; RLS restricts them.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`);

const files = readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();
for (const file of files.filter((f) => f !== HARDENING)) {
  await db.exec(readFileSync(join(migrationsDir, file), 'utf8'));
}
console.log(`applied ${files.length - 1} existing migrations`);

// ------------------------------------------------------------------ seed
await db.exec(`
  insert into auth.users (id, email) values
    ('${ALICE}', 'alice@x.test'), ('${BOB}', 'bob@x.test'), ('${EVE}', 'eve@x.test');
  insert into public.providers (id, user_id, type, display_name, pickup_area, pickup_address)
    values ('${PROVIDER}', '${BOB}', 'LAB', 'Bob Lab', 'Campus', 'Building 4, Room 1');
  insert into public.printers (id, name, lat, lng, provider_id)
    values ('${PRINTER}', 'Bob P1S', 13.87, 100.6, '${PROVIDER}');
  insert into public.printer_materials (printer_id, material, rate_per_cm3)
    values ('${PRINTER}', 'PLA', 2.5);
  insert into public.provider_private (provider_id, exact_address, contact_phone)
    values ('${PROVIDER}', 'Building 4, Room 1, Desk 3', '+66 000');
  insert into public.models (id, user_id, owner, file_name, format, size_bytes, storage_path, bounding_box, volume_cm3)
    values ('${MODEL}', '${ALICE}', '${ALICE}', 'cube.stl', 'stl', 1000, '${ALICE}/x-cube.stl',
            '{"x":10,"y":10,"z":10}', 28.5);
  insert into public.orders (id, order_number, user_id, model_id, printer_id, material, quality, price_snapshot)
    values ('${ORDER}', 'ALICE01', '${ALICE}', '${MODEL}', '${PRINTER}', 'PLA', 'STANDARD', 71.25);
  insert into public.order_status_events (order_id, status) values ('${ORDER}', 'CONFIRMED');
  insert into public.order_messages (order_id, sender_id, body) values ('${ORDER}', '${ALICE}', 'Hi Bob');
  insert into public.pricing_rules (material, rate) values ('PLA', 0.05) on conflict do nothing;
  insert into public.model_files (id, user_id, file_name, material) values (gen_random_uuid(), '${ALICE}', 'old.stl', 'PLA');
  -- signed-URL uploads have no owner
  insert into storage.objects (bucket_id, name, owner) values
    ('models', '${ALICE}/x-cube.stl', null), ('models', '${BOB}/y-part.stl', null);
`);

async function as(role, sub, sql) {
  await db.exec(
    `reset role; select set_config('request.jwt.claim.sub', '${sub ?? ''}', false); set role ${role};`,
  );
  try {
    const res = await db.query(sql);
    return { rows: res.rows, affected: res.affectedRows ?? 0 };
  } catch (error) {
    return { error: error.message };
  } finally {
    await db.exec('reset role;');
  }
}
const count = (r) => r.rows?.[0]?.n;
const denied = (r) => Boolean(r.error) || r.affected === 0;

// --------------------------------------------- BEFORE: demonstrate the holes
const holes = {
  'anon reads orders':
    count(await as('anon', null, 'select count(*)::int as n from public.orders')) > 0,
  'customer rewrites model volume (sets own price)':
    (
      await as(
        'authenticated',
        ALICE,
        `update public.models set volume_cm3 = 0.001 where id = '${MODEL}'`,
      )
    ).affected === 1,
  'provider self-verifies':
    (
      await as(
        'authenticated',
        BOB,
        `update public.providers set is_verified = true where user_id = '${BOB}'`,
      )
    ).affected === 1,
  'stranger reads another user’s model file':
    (
      await as(
        'authenticated',
        EVE,
        `select name from storage.objects where name like '${ALICE}/%'`,
      )
    ).rows?.length === 1,
};
for (const [hole, open] of Object.entries(holes)) console.log(`BEFORE: ${hole}: ${open}`);
await db.exec(`update public.models set volume_cm3 = 28.5 where id = '${MODEL}';
  update public.providers set is_verified = false where user_id = '${BOB}';`);

await db.exec(readFileSync(join(migrationsDir, HARDENING), 'utf8'));
console.log(`applied ${HARDENING}\n`);

// ---------------------------------------------------------------- checks
let failed = 0;
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${JSON.stringify(detail)}`}`);
  if (!ok) failed += 1;
}
let r;

// orders + events
r = await as('anon', null, 'select count(*)::int as n from public.orders');
check('anon cannot read orders', Boolean(r.error) || count(r) === 0, r);
r = await as('authenticated', ALICE, 'select count(*)::int as n from public.orders');
check('customer reads her own order', count(r) === 1, r);
r = await as('authenticated', BOB, 'select count(*)::int as n from public.orders');
check('provider reads orders on his printer', count(r) === 1, r);
r = await as('authenticated', EVE, 'select count(*)::int as n from public.orders');
check('stranger reads no orders', count(r) === 0, r);
r = await as('authenticated', ALICE, `update public.orders set status = 'READY_FOR_PICKUP'`);
check('customer cannot change order status directly', denied(r), r);
r = await as('authenticated', BOB, `update public.orders set price_snapshot = 999`);
check('provider cannot change orders directly (API only)', denied(r), r);
r = await as(
  'authenticated',
  ALICE,
  `insert into public.orders (order_number, user_id, model_id, printer_id, material, quality, price_snapshot)
   values ('FAKE001', '${ALICE}', '${MODEL}', '${PRINTER}', 'PLA', 'STANDARD', 0)`,
);
check('customer cannot insert orders directly', Boolean(r.error), r);
r = await as('authenticated', BOB, 'select count(*)::int as n from public.order_status_events');
check('provider reads the order timeline', count(r) === 1, r);
r = await as('authenticated', EVE, 'select count(*)::int as n from public.order_status_events');
check('stranger reads no timeline events', count(r) === 0, r);
r = await as(
  'authenticated',
  ALICE,
  `insert into public.order_status_events (order_id, status) values ('${ORDER}', 'READY_FOR_PICKUP')`,
);
check('customer cannot forge timeline events', Boolean(r.error), r);

// messages
r = await as('authenticated', BOB, 'select count(*)::int as n from public.order_messages');
check('provider still reads messages on his order', count(r) === 1, r);
r = await as('authenticated', EVE, 'select count(*)::int as n from public.order_messages');
check('stranger reads no messages', count(r) === 0, r);
r = await as(
  'authenticated',
  ALICE,
  `insert into public.order_messages (order_id, sender_id, body) values ('${ORDER}', '${ALICE}', 'direct')`,
);
check('messages are sent through the API only', Boolean(r.error), r);

// models (price input)
r = await as(
  'authenticated',
  ALICE,
  `update public.models set volume_cm3 = 0.001 where id = '${MODEL}'`,
);
check('customer cannot rewrite model volume (price)', denied(r), r);
r = await as('authenticated', ALICE, 'select count(*)::int as n from public.models');
check('customer reads her own model', count(r) === 1, r);
r = await as('authenticated', EVE, 'select count(*)::int as n from public.models');
check('stranger cannot read others’ models', count(r) === 0, r);

// providers / profiles / provider-owned tables
r = await as(
  'authenticated',
  BOB,
  `update public.providers set is_verified = true where user_id = '${BOB}'`,
);
check('provider cannot self-verify', denied(r), r);
r = await as(
  'authenticated',
  EVE,
  `insert into public.providers (user_id, type, display_name, pickup_area, pickup_address, is_verified)
   values ('${EVE}', 'LAB', 'Fake', 'X', 'Somewhere 1', true)`,
);
check('nobody can create a pre-verified provider directly', Boolean(r.error), r);
r = await as('authenticated', BOB, 'select count(*)::int as n from public.providers');
check('provider reads his own provider row', count(r) === 1, r);
r = await as(
  'authenticated',
  ALICE,
  `update public.profiles set full_name = 'X' where id = '${ALICE}'`,
);
check('profile edits go through the API', denied(r), r);
r = await as('authenticated', ALICE, 'select count(*)::int as n from public.profiles');
check('user still reads own profile (app session check)', count(r) === 1, r);
r = await as('authenticated', BOB, `update public.provider_private set contact_phone = 'x'`);
check('provider_private writes go through the API', denied(r), r);
r = await as('authenticated', BOB, 'select count(*)::int as n from public.provider_private');
check('provider reads his private details', count(r) === 1, r);
r = await as('authenticated', EVE, 'select count(*)::int as n from public.provider_private');
check('stranger cannot read provider private details', count(r) === 0, r);
r = await as('authenticated', BOB, `update public.printer_materials set rate_per_cm3 = 0.01`);
check('printer_materials writes go through the API', denied(r), r);

// public catalogue
r = await as('anon', null, 'select count(*)::int as n from public.printers');
check('anyone reads the printer catalogue', count(r) === 1, r);
r = await as('anon', null, 'select count(*)::int as n from public.printer_materials');
check('anyone reads printer materials', count(r) === 1, r);
r = await as('anon', null, 'select count(*)::int as n from public.pricing_rules');
check('anyone reads pricing rules', count(r) >= 1, r);
r = await as('authenticated', BOB, `update public.printers set price_factor = 0.01`);
check('printers are changed through the API only', denied(r), r);
r = await as('authenticated', ALICE, `update public.pricing_rules set rate = 0`);
check('pricing rules cannot be changed by users', denied(r), r);
r = await as('anon', null, 'select count(*)::int as n from public.model_files');
check('anon cannot read legacy model_files', Boolean(r.error) || count(r) === 0, r);

// storage
r = await as('authenticated', ALICE, `select name from storage.objects where bucket_id = 'models'`);
check(
  'customer reads only files in her own folder',
  r.rows?.length === 1 && r.rows[0].name.startsWith(`${ALICE}/`),
  r,
);
r = await as(
  'authenticated',
  EVE,
  `select count(*)::int as n from storage.objects where bucket_id = 'models'`,
);
check('stranger cannot read anyone’s model files', count(r) === 0, r);
r = await as('authenticated', EVE, `delete from storage.objects where name like '${ALICE}/%'`);
check('stranger cannot delete model files', denied(r), r);
r = await as(
  'authenticated',
  EVE,
  `insert into storage.objects (bucket_id, name) values ('models', '${ALICE}/planted.stl')`,
);
check('nobody can drop files into another user’s folder', Boolean(r.error), r);

// the API (service role) is unaffected
r = await as(
  'service_role',
  null,
  `update public.orders set status = 'IN_QUEUE' where id = '${ORDER}'`,
);
check('API can still update orders', !r.error && r.affected === 1, r);
r = await as(
  'service_role',
  null,
  `update public.models set triangle_count = 12 where id = '${MODEL}'`,
);
check('API can still write model metadata', !r.error && r.affected === 1, r);
r = await as(
  'service_role',
  null,
  `insert into public.order_messages (order_id, sender_id, body) values ('${ORDER}', '${BOB}', 'On it')`,
);
check('API can still send messages', !r.error, r);

// foreign key
r = await as(
  'service_role',
  null,
  `insert into public.orders (order_number, user_id, model_id, printer_id, material, quality, price_snapshot)
   values ('BADUSER', '99999999-9999-4999-8999-999999999999', '${MODEL}', '${PRINTER}', 'PLA', 'STANDARD', 1)`,
);
check(
  'orders with an unknown user are rejected (FK)',
  Boolean(r.error) && /foreign key/i.test(r.error),
  r,
);

const rerun = await db.exec(readFileSync(join(migrationsDir, HARDENING), 'utf8')).then(
  () => null,
  (e) => e.message,
);
check('hardening migration can be re-run safely', rerun === null, rerun);

console.log(failed ? `\n${failed} check(s) FAILED` : '\nall checks passed');
process.exit(failed ? 1 : 0);
