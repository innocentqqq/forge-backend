-- Forge local/staging seed data (2 university labs + 3 individual makers).
-- Safe to run repeatedly; all inserts use fixed UUIDs with ON CONFLICT DO NOTHING.

-- 1. Seed demo provider accounts in auth.users (required by providers.user_id FK).
insert into auth.users (
  id,
  instance_id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at
)
values
  (
    '10000000-0000-4000-8000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'lab-engineering@forge.local',
    '$2a$10$abcdefghijklmnopqrstuv',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Engineering Fab Lab"}'::jsonb,
    now(),
    now()
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'lab-design@forge.local',
    '$2a$10$abcdefghijklmnopqrstuv',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Campus Design Studio"}'::jsonb,
    now(),
    now()
  ),
  (
    '10000000-0000-4000-8000-000000000003',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'maker-nina@forge.local',
    '$2a$10$abcdefghijklmnopqrstuv',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Nina Workshop"}'::jsonb,
    now(),
    now()
  ),
  (
    '10000000-0000-4000-8000-000000000004',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'maker-pocket@forge.local',
    '$2a$10$abcdefghijklmnopqrstuv',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Pocket Mini Prints"}'::jsonb,
    now(),
    now()
  ),
  (
    '10000000-0000-4000-8000-000000000005',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'maker-arun@forge.local',
    '$2a$10$abcdefghijklmnopqrstuv',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Arun Precision FDM"}'::jsonb,
    now(),
    now()
  )
on conflict (id) do nothing;

-- 2. Seed providers (2 labs + 3 individuals, including one compact-bed maker).
insert into public.providers (
  id,
  user_id,
  type,
  display_name,
  bio,
  description,
  pickup_area,
  pickup_address,
  latitude,
  longitude,
  status,
  turnaround_days,
  max_active_orders,
  is_open,
  max_queue_size,
  pickup_hours,
  is_verified,
  email_verified_at
)
values
  (
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'LAB',
    'Engineering Fab Lab',
    'University fabrication lab with large-format FDM printers and fast weekday turnaround.',
    'University fabrication lab with large-format FDM printers and fast weekday turnaround.',
    'Bang Khen Campus',
    'Engineering Building, Room 204, Bang Khen',
    13.8708,
    100.6053,
    'active',
    2,
    12,
    true,
    12,
    '{"monday":{"open":"09:00","close":"17:00"},"tuesday":{"open":"09:00","close":"17:00"},"wednesday":{"open":"09:00","close":"17:00"},"thursday":{"open":"09:00","close":"17:00"},"friday":{"open":"09:00","close":"17:00"}}'::jsonb,
    true,
    now()
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000002',
    'LAB',
    'Campus Design Studio',
    'High-detail prototyping lab specializing in multi-color PLA, PETG, and flexible TPU.',
    'High-detail prototyping lab specializing in multi-color PLA, PETG, and flexible TPU.',
    'Ramintra District',
    'Design Pavilion, Floor 1, Ramintra',
    13.8685,
    100.6112,
    'active',
    3,
    8,
    true,
    8,
    '{"monday":{"open":"10:00","close":"18:00"},"wednesday":{"open":"10:00","close":"18:00"},"friday":{"open":"10:00","close":"18:00"}}'::jsonb,
    true,
    now()
  ),
  (
    '20000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000003',
    'INDIVIDUAL',
    'Nina Workshop',
    'Independent maker running tuned Bambu Lab printers for clean functional parts.',
    'Independent maker running tuned Bambu Lab printers for clean functional parts.',
    'Lak Si',
    'BTS Wat Phra Sri Mahathat Exit 2',
    13.8752,
    100.5988,
    'active',
    2,
    5,
    true,
    5,
    '{"tuesday":{"open":"18:00","close":"21:00"},"thursday":{"open":"18:00","close":"21:00"},"saturday":{"open":"10:00","close":"16:00"}}'::jsonb,
    true,
    now()
  ),
  (
    '20000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000004',
    'INDIVIDUAL',
    'Pocket Mini Prints',
    'Budget-friendly compact desktop printer for small brackets, miniatures, and keycaps.',
    'Budget-friendly compact desktop printer for small brackets, miniatures, and keycaps.',
    'Anusawari',
    'Central Ramintra Main Entrance',
    13.8721,
    100.6024,
    'active',
    1,
    4,
    true,
    4,
    '{"monday":{"open":"17:00","close":"20:00"},"friday":{"open":"17:00","close":"20:00"},"sunday":{"open":"11:00","close":"17:00"}}'::jsonb,
    false,
    now()
  ),
  (
    '20000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000000005',
    'INDIVIDUAL',
    'Arun Precision FDM',
    'Enclosed chamber ABS and PETG engineering prints with tight dimensional tolerances.',
    'Enclosed chamber ABS and PETG engineering prints with tight dimensional tolerances.',
    'Saphan Mai',
    'BTS Sai Yud Station Lobby',
    13.8884,
    100.6095,
    'active',
    4,
    6,
    true,
    6,
    '{"monday":{"open":"18:30","close":"21:30"},"wednesday":{"open":"18:30","close":"21:30"},"saturday":{"open":"12:00","close":"18:00"}}'::jsonb,
    true,
    now()
  )
on conflict (id) do nothing;

-- 3. Seed provider_private & agreements.
insert into public.provider_private (provider_id, exact_address, exact_latitude, exact_longitude, pickup_instructions, contact_phone)
values
  ('20000000-0000-4000-8000-000000000001', 'Engineering Building Room 204, Bang Khen', 13.8708, 100.6053, 'Check in at the front lab desk with your order number.', '+66 2-555-0101'),
  ('20000000-0000-4000-8000-000000000002', 'Design Pavilion Floor 1, Ramintra', 13.8685, 100.6112, 'Pickup shelf beside the laser cutter bay.', '+66 2-555-0102'),
  ('20000000-0000-4000-8000-000000000003', '42 Phahonyothin Soi 55, Lak Si', 13.8749, 100.5991, 'Message 10 minutes before arrival at lobby.', '+66 81-555-0103'),
  ('20000000-0000-4000-8000-000000000004', '18 Ramintra Rd Soi 5, Anusawari', 13.8719, 100.6021, 'Meet at the ground-floor coffee kiosk.', '+66 81-555-0104'),
  ('20000000-0000-4000-8000-000000000005', '99 Phahonyothin Soi 52, Saphan Mai', 13.8881, 100.6098, 'Security desk pickup available until 21:30.', '+66 81-555-0105')
on conflict (provider_id) do nothing;

insert into public.provider_agreements (provider_id, liability, payment_terms, prohibited_items, safe_pickup)
values
  ('20000000-0000-4000-8000-000000000001', true, true, true, true),
  ('20000000-0000-4000-8000-000000000002', true, true, true, true),
  ('20000000-0000-4000-8000-000000000003', true, true, true, true),
  ('20000000-0000-4000-8000-000000000004', true, true, true, true),
  ('20000000-0000-4000-8000-000000000005', true, true, true, true)
on conflict (provider_id) do nothing;

-- 4. Seed printers (includes Pocket Mini 120x120x120 mm so large-model fit checks are testable).
insert into public.printers (
  id,
  provider_id,
  name,
  model_name,
  technology,
  build_volume,
  materials,
  best_quality,
  is_active,
  price_per_cm3,
  minimum_order,
  lat,
  lng,
  printer_count,
  price_factor,
  est_completion_hours_per_unit,
  location_details
)
values
  (
    '30000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'Prusa XL Large-Format',
    'Prusa XL',
    'FDM',
    '{"x":360,"y":360,"z":360}'::jsonb,
    array['PLA','PETG','ABS']::material_enum[],
    'HIGH',
    true,
    0.05,
    1.50,
    13.8708,
    100.6053,
    4,
    1.0,
    12,
    'Engineering Building Room 204'
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000002',
    'Bambu Lab X1 Carbon Studio',
    'Bambu Lab X1C',
    'FDM',
    '{"x":256,"y":256,"z":256}'::jsonb,
    array['PLA','PETG','TPU']::material_enum[],
    'HIGH',
    true,
    0.06,
    2.00,
    13.8685,
    100.6112,
    3,
    1.1,
    18,
    'Design Pavilion Floor 1'
  ),
  (
    '30000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000003',
    'Bambu Lab P1S',
    'Bambu Lab P1S',
    'FDM',
    '{"x":256,"y":256,"z":256}'::jsonb,
    array['PLA','PETG']::material_enum[],
    'HIGH',
    true,
    0.045,
    1.00,
    13.8752,
    100.5988,
    2,
    0.95,
    10,
    'Lak Si pickup area'
  ),
  (
    '30000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000004',
    'Voron 0.2 Compact',
    'Voron 0.2',
    'FDM',
    '{"x":120,"y":120,"z":120}'::jsonb,
    array['PLA']::material_enum[],
    'STANDARD',
    true,
    0.035,
    0.50,
    13.8721,
    100.6024,
    1,
    0.85,
    6,
    'Anusawari pickup area'
  ),
  (
    '30000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000000005',
    'Voron 2.4 Enclosed 300',
    'Voron 2.4 300',
    'FDM',
    '{"x":300,"y":300,"z":300}'::jsonb,
    array['ABS','PETG','TPU']::material_enum[],
    'HIGH',
    true,
    0.07,
    2.50,
    13.8884,
    100.6095,
    1,
    1.2,
    24,
    'Saphan Mai pickup area'
  )
on conflict (id) do nothing;

-- 5. Seed per-material pricing rows.
insert into public.printer_materials (printer_id, material, rate_per_cm3, minimum_order, colors)
values
  ('30000000-0000-4000-8000-000000000001', 'PLA', 0.05, 1.50, array['Matte Black','Arctic White','Cobalt Blue','Slate Grey']),
  ('30000000-0000-4000-8000-000000000001', 'PETG', 0.08, 2.00, array['Clear','Matte Black','Signal Orange']),
  ('30000000-0000-4000-8000-000000000001', 'ABS', 0.07, 2.50, array['Matte Black','Slate Grey']),
  ('30000000-0000-4000-8000-000000000002', 'PLA', 0.06, 2.00, array['Arctic White','Signal Orange','Cobalt Blue','Matte Black']),
  ('30000000-0000-4000-8000-000000000002', 'PETG', 0.085, 2.00, array['Clear','Cobalt Blue']),
  ('30000000-0000-4000-8000-000000000002', 'TPU', 0.12, 3.00, array['Matte Black','Signal Orange']),
  ('30000000-0000-4000-8000-000000000003', 'PLA', 0.045, 1.00, array['Matte Black','Arctic White','Slate Grey']),
  ('30000000-0000-4000-8000-000000000003', 'PETG', 0.075, 1.50, array['Matte Black','Clear']),
  ('30000000-0000-4000-8000-000000000004', 'PLA', 0.035, 0.50, array['Matte Black','Arctic White']),
  ('30000000-0000-4000-8000-000000000005', 'ABS', 0.07, 2.50, array['Matte Black','Slate Grey']),
  ('30000000-0000-4000-8000-000000000005', 'PETG', 0.08, 2.50, array['Matte Black','Cobalt Blue']),
  ('30000000-0000-4000-8000-000000000005', 'TPU', 0.115, 3.00, array['Matte Black'])
on conflict (printer_id, material) do nothing;
