import crypto from 'node:crypto';
import type {
  OrderCustomerContact,
  OrderMessage,
  OrderMessageRole,
  ProviderReview,
} from '@forge/types';
import { supabaseAdmin } from '../../config/supabase';
import { AppError } from '../../middleware/error';
import { estimatePrice, MATERIAL_RATES } from '../pricing/pricing.service';
import { sendPushToProvider, sendPushToUser } from '../notifications/push.service';
import { projectDemoOrder } from './orders.demo';
import type {
  CreateOrderInput,
  CreateReviewInput,
  ProgressInput,
  StatusInput,
} from './orders.schemas';
import {
  CUSTOMER_STATUS_UPDATES,
  PROVIDER_STATUS_UPDATES,
  STATUS_TRANSITIONS,
  type Material,
  type OrderMessageRow,
  type OrderRow,
  type OrderStatus,
  type OrderWithRelations,
  type PrinterForOrder,
  type ProviderForOrder,
} from './orders.types';

const DEFAULT_BUILD_VOLUME = { x: 220, y: 220, z: 250 };
const CONFIRMED_OR_LATER: readonly OrderStatus[] = [
  'CONFIRMED',
  'IN_QUEUE',
  'PRINTING',
  'READY_FOR_PICKUP',
  'PICKED_UP',
  'COMPLETED',
];

interface PrinterMaterialRate {
  material: Material;
  rate_per_cm3: number | string | null;
  minimum_order?: number | string | null;
}

const PROGRESS_EDITABLE_STATUSES: readonly OrderStatus[] = [
  'CONFIRMED',
  'IN_QUEUE',
  'PRINTING',
  'READY_FOR_PICKUP',
];

const ACTIVE_QUEUE_STATUSES: readonly OrderStatus[] = [
  'PENDING_ACCEPTANCE',
  'CONFIRMED',
  'IN_QUEUE',
  'PRINTING',
];

function generateOrderNumber(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = crypto.randomBytes(7);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function numberOrNull(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function fitsPrinter(printer: PrinterForOrder, box: { x: number; y: number; z: number }): boolean {
  const bed = printer.build_volume ?? DEFAULT_BUILD_VOLUME;
  return box.x <= bed.x && box.y <= bed.y && box.z <= bed.z;
}

/** A provider cannot place an order for a model printed on their own printer. */
export function assertNotSelfOrder(userId: string, provider: ProviderForOrder): void {
  if (provider.user_id && provider.user_id === userId) {
    throw new AppError(403, 'CANNOT_ORDER_OWN_MODEL', 'You cannot order from yourself');
  }
}

/** Provider-specific rates win over the legacy printer column and global rates. */
export function configuredPrinterRate(printer: PrinterForOrder, material: Material): number | null {
  const rates = (printer.printer_materials as PrinterMaterialRate[] | undefined) ?? [];
  const configured = rates.find((rate) => rate.material === material);
  if (!configured) return null;
  const parsed = Number(configured.rate_per_cm3);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function configuredMinimumOrder(printer: PrinterForOrder, material: Material): number {
  const rates = (printer.printer_materials as PrinterMaterialRate[] | undefined) ?? [];
  const configured = rates.find((rate) => rate.material === material);
  const materialMin = numberOrNull(configured?.minimum_order);
  const printerMin = numberOrNull(printer.minimum_order);
  return Math.max(0, materialMin ?? printerMin ?? 0);
}

function supportsMaterial(printer: PrinterForOrder, material: Material): boolean {
  const rates = (printer.printer_materials as PrinterMaterialRate[] | undefined) ?? [];
  if (rates.length > 0) {
    return rates.some(
      (rate) => rate.material === material && (numberOrNull(rate.rate_per_cm3) ?? 0) > 0,
    );
  }
  const materials = printer.materials ?? [];
  if (materials.length === 0) return true;
  return materials.includes(material);
}

/**
 * Exact addresses belong to provider_private. They are only revealed to the
 * customer once an individual provider has accepted the order.
 */
export function addressForOrder(
  status: OrderStatus,
  providerType: ProviderForOrder['type'],
  exactAddress: string | null | undefined,
  pickupAddress: string | null | undefined,
): string | null {
  if (providerType === 'LAB') return pickupAddress ?? null;
  if (!CONFIRMED_OR_LATER.includes(status)) return null;
  return exactAddress ?? pickupAddress ?? null;
}

/**
 * Private contact phone numbers follow the same acceptance gate as exact
 * addresses for individual makers so contact info isn't leaked before acceptance.
 */
export function phoneForOrder(
  status: OrderStatus,
  providerType: ProviderForOrder['type'],
  phone: string | null | undefined,
): string | null {
  if (providerType === 'LAB') return phone ?? null;
  if (!CONFIRMED_OR_LATER.includes(status)) return null;
  return phone ?? null;
}

export function assertTransition(from: OrderStatus, to: OrderStatus): void {
  if (!STATUS_TRANSITIONS[from].includes(to)) {
    throw new AppError(
      409,
      'INVALID_STATUS_TRANSITION',
      `Cannot change order status from ${from} to ${to}`,
    );
  }
}

/** Pickup is confirmed by the customer; every other handoff is provider-controlled. */
export function assertStatusForRole(isCustomer: boolean, status: OrderStatus): void {
  const allowed = isCustomer ? CUSTOMER_STATUS_UPDATES : PROVIDER_STATUS_UPDATES;
  if (!allowed.includes(status)) {
    throw new AppError(
      403,
      'FORBIDDEN',
      isCustomer ? 'Only the provider can set this status' : 'Only the customer can confirm pickup',
    );
  }
}

async function getModelForCustomer(modelId: string, userId: string) {
  const { data, error } = await supabaseAdmin
    .from('models')
    .select('id, user_id, owner, volume_cm3, bounding_box')
    .eq('id', modelId)
    .maybeSingle();

  if (error) throw new AppError(500, 'MODEL_FETCH_FAILED', 'Could not load the model');
  if (!data) throw new AppError(404, 'MODEL_NOT_FOUND', 'Model not found');

  const ownerId = (data.owner as string | null) ?? (data.user_id as string | null);
  if (ownerId && ownerId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'This model belongs to another user');
  }

  const volumeCm3 = numberOrNull(data.volume_cm3);
  const boundingBox = data.bounding_box as { x: number; y: number; z: number } | null;
  if (!volumeCm3 || volumeCm3 <= 0 || !boundingBox) {
    throw new AppError(422, 'INVALID_MODEL', 'The model has no usable volume or bounding box');
  }

  return { volumeCm3, boundingBox };
}

async function getProviderById(providerId: string): Promise<ProviderForOrder | null> {
  const { data, error } = await supabaseAdmin
    .from('providers')
    .select(
      'id, user_id, type, display_name, pickup_area, pickup_address, status, is_open, max_queue_size, max_active_orders',
    )
    .eq('id', providerId)
    .maybeSingle();

  if (error) throw new AppError(500, 'PROVIDER_FETCH_FAILED', 'Could not load the provider');
  const provider = (data as ProviderForOrder | null) ?? null;
  if (!provider) return null;

  const { data: privateRow } = await supabaseAdmin
    .from('provider_private')
    .select('exact_address, contact_phone')
    .eq('provider_id', providerId)
    .maybeSingle();
  return {
    ...provider,
    exact_address: (privateRow?.exact_address as string | null) ?? null,
    contact_phone: (privateRow?.contact_phone as string | null) ?? null,
  };
}

async function getProviderForPrinter(printerId: string): Promise<ProviderForOrder | null> {
  const { data: printer, error: printerError } = await supabaseAdmin
    .from('printers')
    .select('provider_id')
    .eq('id', printerId)
    .maybeSingle();

  if (printerError) throw new AppError(500, 'PRINTER_FETCH_FAILED', 'Could not load the printer');
  if (!printer?.provider_id) return null;
  return getProviderById(printer.provider_id as string);
}

async function assertProviderAcceptingOrders(provider: ProviderForOrder): Promise<void> {
  if (provider.status && provider.status !== 'active') {
    throw new AppError(409, 'PROVIDER_UNAVAILABLE', 'This provider is not currently active');
  }
  if (provider.is_open === false) {
    throw new AppError(409, 'PROVIDER_CLOSED', 'This provider is not currently accepting orders');
  }

  const limit = provider.max_active_orders ?? provider.max_queue_size;
  if (typeof limit === 'number' && limit > 0) {
    const { data: printers } = await supabaseAdmin
      .from('printers')
      .select('id')
      .eq('provider_id', provider.id);
    const printerIds = (printers ?? []).map((p) => p.id as string);
    if (printerIds.length > 0) {
      const { count } = await supabaseAdmin
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .in('printer_id', printerIds)
        .in('status', ACTIVE_QUEUE_STATUSES as unknown as string[]);
      if (typeof count === 'number' && count >= limit) {
        throw new AppError(
          409,
          'PROVIDER_QUEUE_FULL',
          'This provider has reached their active order limit',
        );
      }
    }
  }
}

async function selectPrinter(
  input: CreateOrderInput,
  box: { x: number; y: number; z: number },
): Promise<{ provider: ProviderForOrder; printer: PrinterForOrder }> {
  if (!input.usedProviderId) {
    const { data: printer, error } = await supabaseAdmin
      .from('printers')
      .select('*, printer_materials(*)')
      .eq('id', input.providerOrPrinterId)
      .maybeSingle();

    if (error) throw new AppError(500, 'PRINTER_FETCH_FAILED', 'Could not load the printer');
    if (!printer) throw new AppError(404, 'PRINTER_NOT_FOUND', 'Printer not found');

    const typedPrinter = printer as PrinterForOrder;
    if (typedPrinter.is_active === false) {
      throw new AppError(409, 'PRINTER_INACTIVE', 'This printer is currently paused');
    }
    if (!supportsMaterial(typedPrinter, input.material)) {
      throw new AppError(
        409,
        'MATERIAL_NOT_SUPPORTED',
        `This printer does not support ${input.material}`,
      );
    }
    if (!fitsPrinter(typedPrinter, box)) {
      throw new AppError(
        409,
        'MODEL_TOO_LARGE',
        'This model exceeds the selected printer build volume',
      );
    }

    const provider = await getProviderForPrinter(typedPrinter.id);
    if (!provider) throw new AppError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
    await assertProviderAcceptingOrders(provider);
    return { provider, printer: typedPrinter };
  }

  const { data: provider, error } = await supabaseAdmin
    .from('providers')
    .select(
      'id, user_id, type, display_name, pickup_area, pickup_address, status, is_open, max_queue_size, max_active_orders, printers(*, printer_materials(*))',
    )
    .eq('id', input.providerOrPrinterId)
    .maybeSingle();

  if (error) throw new AppError(500, 'PROVIDER_FETCH_FAILED', 'Could not load the provider');
  if (!provider) throw new AppError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');

  const { printers: rawPrinters, ...providerFields } = provider;
  const typedProvider = providerFields as ProviderForOrder;
  await assertProviderAcceptingOrders(typedProvider);

  const printers = ((rawPrinters ?? []) as PrinterForOrder[]).filter(
    (printer) =>
      printer.is_active !== false &&
      supportsMaterial(printer, input.material) &&
      fitsPrinter(printer, box),
  );
  printers.sort((a, b) => {
    const aRate =
      configuredPrinterRate(a, input.material) ??
      numberOrNull(a.price_per_cm3) ??
      Number.POSITIVE_INFINITY;
    const bRate =
      configuredPrinterRate(b, input.material) ??
      numberOrNull(b.price_per_cm3) ??
      Number.POSITIVE_INFINITY;
    return aRate - bRate;
  });

  const printer = printers[0];
  if (!printer) {
    throw new AppError(
      409,
      'NO_SUITABLE_PRINTER',
      'This provider has no printer that can make this model with the selected material',
    );
  }

  return { provider: typedProvider, printer };
}

async function getCustomerContact(userId: string | null): Promise<OrderCustomerContact | null> {
  if (!userId) return null;
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, phone')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw new AppError(500, 'PROFILE_FETCH_FAILED', 'Could not load the customer');
  if (!data) return null;
  return {
    id: data.id as string,
    fullName: (data.full_name as string | null) ?? null,
    phone: (data.phone as string | null) ?? null,
  };
}

async function formatOrder(
  order: OrderRow,
  provider: ProviderForOrder | null,
  events?: OrderWithRelations['order_status_events'],
): Promise<OrderWithRelations> {
  const result: OrderWithRelations = {
    ...(order as OrderWithRelations),
    modelId: order.model_id,
    price_snapshot: Number(order.price_snapshot),
    progress: Number(order.progress),
  };

  const customer = await getCustomerContact(order.user_id);
  if (customer) result.customer = customer;

  if (provider) {
    result.provider = {
      id: provider.id,
      type: provider.type,
      displayName: provider.display_name,
      pickupArea: provider.pickup_area,
      pickupAddress: addressForOrder(
        order.status,
        provider.type,
        provider.exact_address,
        provider.pickup_address,
      ),
      phone: phoneForOrder(order.status, provider.type, provider.contact_phone),
    };
  }

  if (events) result.order_status_events = events;
  return result;
}

async function loadOrder(orderId: string): Promise<OrderWithRelations> {
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select('*, printers(*), order_status_events(*)')
    .eq('id', orderId)
    .maybeSingle();

  if (error) throw new AppError(500, 'ORDER_FETCH_FAILED', 'Could not load the order');
  if (!data) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');

  const order = data as OrderRow & {
    printers: PrinterForOrder | null;
    order_status_events: OrderWithRelations['order_status_events'];
  };
  const provider = order.printers ? await getProviderForPrinter(order.printers.id) : null;

  return formatOrder(projectDemoOrder(order), provider, order.order_status_events);
}

async function assertProviderOwnsOrder(order: OrderRow, userId: string): Promise<void> {
  if (!order.printer_id) throw new AppError(403, 'FORBIDDEN', 'Provider access required');

  const { data: printer, error } = await supabaseAdmin
    .from('printers')
    .select('provider_id')
    .eq('id', order.printer_id)
    .maybeSingle();

  if (error) throw new AppError(500, 'PRINTER_FETCH_FAILED', 'Could not load the printer');
  if (!printer?.provider_id) throw new AppError(403, 'FORBIDDEN', 'Provider access required');

  const { data: provider, error: providerError } = await supabaseAdmin
    .from('providers')
    .select('user_id')
    .eq('id', printer.provider_id as string)
    .maybeSingle();

  if (providerError)
    throw new AppError(500, 'PROVIDER_FETCH_FAILED', 'Could not load the provider');
  if (provider?.user_id !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'This order belongs to another provider');
  }
}

async function recordEvent(orderId: string, status: OrderStatus, notes: string): Promise<void> {
  const { error } = await supabaseAdmin.from('order_status_events').insert({
    order_id: orderId,
    status,
    notes,
  });
  if (error) throw new AppError(500, 'EVENT_CREATE_FAILED', 'Could not save the status event');
}

export async function createOrder(
  userId: string,
  input: CreateOrderInput,
): Promise<OrderWithRelations> {
  const { volumeCm3, boundingBox } = await getModelForCustomer(input.modelId, userId);
  const { provider, printer } = await selectPrinter(input, boundingBox);
  assertNotSelfOrder(userId, provider);

  const rate =
    configuredPrinterRate(printer, input.material) ??
    numberOrNull(printer.price_per_cm3) ??
    MATERIAL_RATES[input.material];
  const baseEstimate = estimatePrice({
    material: input.material as Material,
    volumeCm3,
    quantity: input.quantity,
    quality: input.quality,
  });
  const minimumOrder = configuredMinimumOrder(printer, input.material);
  const priceSnapshot = Math.max(
    baseEstimate * (rate / MATERIAL_RATES[input.material]),
    minimumOrder,
  );

  const status: OrderStatus = provider.type === 'INDIVIDUAL' ? 'PENDING_ACCEPTANCE' : 'CONFIRMED';
  const etaHours = numberOrNull(printer.est_completion_hours_per_unit) ?? 24;
  const now = new Date().toISOString();

  const { data, error } = await supabaseAdmin
    .from('orders')
    .insert({
      order_number: generateOrderNumber(),
      user_id: userId,
      model_id: input.modelId,
      printer_id: printer.id,
      material: input.material,
      quality: input.quality,
      color: input.color,
      payment_method: input.paymentMethod,
      infill: input.infill,
      quantity: input.quantity,
      price_snapshot: Number(priceSnapshot.toFixed(2)),
      status,
      progress: 0,
      eta: new Date(Date.now() + etaHours * input.quantity * 3_600_000).toISOString(),
      created_at: now,
      updated_at: now,
    })
    .select()
    .single();

  if (error || !data) throw new AppError(500, 'ORDER_CREATE_FAILED', 'Could not create the order');

  const order = data as OrderRow;
  await recordEvent(
    order.id,
    status,
    status === 'PENDING_ACCEPTANCE'
      ? 'Order placed. Waiting for the provider to accept.'
      : 'Order created and confirmed.',
  );

  void sendPushToUser(
    provider.user_id,
    {
      title: `New print order #${order.order_number}`,
      body: `${input.material} · ${input.quality} · Qty ${input.quantity}`,
      data: { orderId: order.id, type: 'order_created' },
    },
    'order',
  );

  return formatOrder(order, provider);
}

type OrderWithEmbedded = OrderRow & {
  printers?: PrinterForOrder | null;
  order_status_events?: OrderWithRelations['order_status_events'];
};

function formatOrderSync(
  order: OrderRow,
  provider: ProviderForOrder | null,
  customer: OrderCustomerContact | null,
  events?: OrderWithRelations['order_status_events'],
): OrderWithRelations {
  const result: OrderWithRelations = {
    ...(order as OrderWithRelations),
    modelId: order.model_id,
    price_snapshot: Number(order.price_snapshot),
    progress: Number(order.progress),
  };

  if (customer) result.customer = customer;

  if (provider) {
    result.provider = {
      id: provider.id,
      type: provider.type,
      displayName: provider.display_name,
      pickupArea: provider.pickup_area,
      pickupAddress: addressForOrder(
        order.status,
        provider.type,
        provider.exact_address,
        provider.pickup_address,
      ),
      phone: phoneForOrder(order.status, provider.type, provider.contact_phone),
    };
  }

  if (events) result.order_status_events = events;
  return result;
}

/**
 * Batch-hydrates providers, private pickup/phone details, and customer contacts
 * in 3 fixed queries instead of 3–4 queries per order (eliminates N+1 queries).
 */
async function batchFormatOrders(
  rows: OrderWithEmbedded[],
  fixedProvider?: ProviderForOrder | null,
): Promise<OrderWithRelations[]> {
  if (rows.length === 0) return [];

  const customerIds = [
    ...new Set(rows.map((r) => r.user_id).filter((id): id is string => Boolean(id))),
  ];
  const providerIds = fixedProvider
    ? []
    : [
        ...new Set(
          rows
            .map((r) => r.printers?.provider_id)
            .filter((id): id is string => typeof id === 'string' && id.length > 0),
        ),
      ];

  const [customersRes, providersRes, privateRes] = await Promise.all([
    customerIds.length > 0
      ? supabaseAdmin.from('profiles').select('id, full_name, phone').in('id', customerIds)
      : Promise.resolve({ data: [], error: null }),
    providerIds.length > 0
      ? supabaseAdmin
          .from('providers')
          .select(
            'id, user_id, type, display_name, pickup_area, pickup_address, status, is_open, max_queue_size, max_active_orders',
          )
          .in('id', providerIds)
      : Promise.resolve({ data: [], error: null }),
    providerIds.length > 0
      ? supabaseAdmin
          .from('provider_private')
          .select('provider_id, exact_address, contact_phone')
          .in('provider_id', providerIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const customersById = new Map<string, OrderCustomerContact>();
  for (const row of (customersRes.data ?? []) as Array<{
    id: string;
    full_name: string | null;
    phone: string | null;
  }>) {
    customersById.set(row.id, {
      id: row.id,
      fullName: row.full_name ?? null,
      phone: row.phone ?? null,
    });
  }

  const privateByProviderId = new Map<
    string,
    { exact_address: string | null; contact_phone: string | null }
  >();
  for (const row of (privateRes.data ?? []) as Array<{
    provider_id: string;
    exact_address: string | null;
    contact_phone: string | null;
  }>) {
    privateByProviderId.set(row.provider_id, {
      exact_address: row.exact_address ?? null,
      contact_phone: row.contact_phone ?? null,
    });
  }

  const providersById = new Map<string, ProviderForOrder>();
  for (const row of (providersRes.data ?? []) as ProviderForOrder[]) {
    const priv = privateByProviderId.get(row.id);
    providersById.set(row.id, {
      ...row,
      exact_address: priv?.exact_address ?? null,
      contact_phone: priv?.contact_phone ?? null,
    });
  }

  return rows.map((row) => {
    const projected = projectDemoOrder(row);
    const provider =
      fixedProvider ??
      (row.printers?.provider_id ? (providersById.get(row.printers.provider_id) ?? null) : null);
    const customer = row.user_id ? (customersById.get(row.user_id) ?? null) : null;
    return formatOrderSync(projected, provider, customer, row.order_status_events);
  });
}

export async function listCustomerOrders(userId: string): Promise<OrderWithRelations[]> {
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select('*, printers(*), order_status_events(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new AppError(500, 'ORDER_FETCH_FAILED', 'Could not load orders');

  return batchFormatOrders((data ?? []) as OrderWithEmbedded[]);
}

export async function listProviderOrders(userId: string): Promise<OrderWithRelations[]> {
  const { data: provider, error: providerError } = await supabaseAdmin
    .from('providers')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();

  if (providerError)
    throw new AppError(500, 'PROVIDER_FETCH_FAILED', 'Could not load the provider');
  if (!provider) throw new AppError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');

  const { data: printers, error: printerError } = await supabaseAdmin
    .from('printers')
    .select('id')
    .eq('provider_id', provider.id as string);

  if (printerError) throw new AppError(500, 'PRINTER_FETCH_FAILED', 'Could not load printers');
  const ids = (printers ?? []).map((printer) => printer.id as string);
  if (ids.length === 0) return [];

  const { data, error } = await supabaseAdmin
    .from('orders')
    .select('*, printers(*), order_status_events(*)')
    .in('printer_id', ids)
    .order('created_at', { ascending: false });

  if (error) throw new AppError(500, 'ORDER_FETCH_FAILED', 'Could not load orders');

  const providerRow = await getProviderById(provider.id as string);
  return batchFormatOrders((data ?? []) as OrderWithEmbedded[], providerRow);
}

export async function getOrder(userId: string, orderId: string): Promise<OrderWithRelations> {
  const order = await loadOrder(orderId);
  const customer = order.user_id === userId;
  let providerOwns = false;
  if (!customer && order.printers?.provider_id) {
    const { data } = await supabaseAdmin
      .from('providers')
      .select('user_id')
      .eq('id', order.printers.provider_id)
      .maybeSingle();
    providerOwns = data?.user_id === userId;
  }
  if (!customer && !providerOwns) {
    throw new AppError(403, 'FORBIDDEN', 'This order belongs to another customer');
  }
  return order;
}

export async function updateProgress(
  userId: string,
  orderId: string,
  input: ProgressInput,
): Promise<OrderWithRelations> {
  const current = await loadOrder(orderId);
  await assertProviderOwnsOrder(current, userId);

  const nextStatus = (input.status as OrderStatus | undefined) ?? current.status;
  if (input.status !== undefined) {
    assertStatusForRole(false, nextStatus);
    // Providers see the projected demo status, so validate against that view
    // when they take over a running demo with a manual update.
    const visibleStatus = projectDemoOrder(current).status;
    assertTransition(visibleStatus, nextStatus);
  } else if (!PROGRESS_EDITABLE_STATUSES.includes(current.status)) {
    throw new AppError(
      409,
      'INVALID_STATUS_TRANSITION',
      `Cannot update progress while order is ${current.status}`,
    );
  }

  const { error } = await supabaseAdmin
    .from('orders')
    .update({
      status: nextStatus,
      progress: input.progress,
      demo_started_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', orderId);

  if (error) throw new AppError(500, 'ORDER_UPDATE_FAILED', 'Could not update the order');
  if (nextStatus !== current.status) {
    await recordEvent(orderId, nextStatus, `Status updated to ${nextStatus}`);
    void sendPushToUser(
      current.user_id,
      {
        title: `Order #${current.order_number} updated`,
        body: `Status is now ${nextStatus.replace(/_/g, ' ').toLowerCase()}.`,
        data: { orderId, status: nextStatus, type: 'order_status' },
      },
      'order',
    );
  }

  return loadOrder(orderId);
}

export async function updateStatus(
  userId: string,
  orderId: string,
  input: StatusInput,
): Promise<OrderWithRelations> {
  const current = await loadOrder(orderId);
  const nextStatus = input.status as OrderStatus;
  const isCustomer = current.user_id === userId;

  if (isCustomer) assertStatusForRole(true, nextStatus);
  else {
    await assertProviderOwnsOrder(current, userId);
    assertStatusForRole(false, nextStatus);
  }

  // Both roles act on what they can see. During a demo the stored status can
  // lag behind the projected status the customer sees on the tracking screen.
  const visibleStatus = projectDemoOrder(current).status;
  assertTransition(visibleStatus, nextStatus);

  const progressByStatus: Record<OrderStatus, number> = {
    PENDING_ACCEPTANCE: 0,
    CONFIRMED: 10,
    IN_QUEUE: 30,
    PRINTING: 75,
    READY_FOR_PICKUP: 100,
    PICKED_UP: 100,
    COMPLETED: 100,
    DECLINED: 0,
    CANCELLED: current.progress,
  };

  const { error } = await supabaseAdmin
    .from('orders')
    .update({
      status: nextStatus,
      progress: progressByStatus[nextStatus],
      demo_started_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', orderId);

  if (error) throw new AppError(500, 'ORDER_UPDATE_FAILED', 'Could not update the order');
  await recordEvent(orderId, nextStatus, input.notes ?? `Status updated to ${nextStatus}`);

  if (isCustomer) {
    void sendPushToProvider(
      current.printers?.provider_id,
      {
        title: `Order #${current.order_number} ${nextStatus.replace(/_/g, ' ').toLowerCase()}`,
        body: input.notes ?? `Customer updated order status to ${nextStatus}.`,
        data: { orderId, status: nextStatus, type: 'order_status' },
      },
      'order',
    );
  } else {
    void sendPushToUser(
      current.user_id,
      {
        title: `Order #${current.order_number} updated`,
        body: `Status is now ${nextStatus.replace(/_/g, ' ').toLowerCase()}.`,
        data: { orderId, status: nextStatus, type: 'order_status' },
      },
      'order',
    );
  }

  return loadOrder(orderId);
}

export async function acceptOrder(userId: string, orderId: string): Promise<OrderWithRelations> {
  return updateStatus(userId, orderId, {
    status: 'CONFIRMED',
    notes: 'Provider accepted the order.',
  });
}

export async function declineOrder(userId: string, orderId: string): Promise<OrderWithRelations> {
  return updateStatus(userId, orderId, {
    status: 'DECLINED',
    notes: 'Provider declined the order.',
  });
}

/** Dev-only helper: accept if needed, then let GET /orders project a 60-second print. */
export async function startDemoPrint(userId: string, orderId: string): Promise<OrderWithRelations> {
  if (process.env.NODE_ENV === 'production' && process.env.ENABLE_DEMO_ENDPOINTS !== 'true') {
    throw new AppError(403, 'DEMO_DISABLED', 'Demo print endpoints are disabled in production');
  }

  let current = await loadOrder(orderId);
  await assertProviderOwnsOrder(current, userId);

  if (current.status === 'PENDING_ACCEPTANCE') {
    current = await acceptOrder(userId, orderId);
  } else if (!['CONFIRMED', 'IN_QUEUE', 'PRINTING'].includes(current.status)) {
    throw new AppError(
      409,
      'DEMO_NOT_AVAILABLE',
      `A ${current.status} order cannot be used for the print demo.`,
    );
  }

  const now = new Date().toISOString();
  const { error } = await supabaseAdmin
    .from('orders')
    .update({ status: current.status, progress: 0, demo_started_at: now, updated_at: now })
    .eq('id', orderId);

  if (error) throw new AppError(500, 'ORDER_UPDATE_FAILED', 'Could not start the demo print');
  await recordEvent(
    orderId,
    current.status,
    'Demo print started. Progress advances automatically.',
  );

  return loadOrder(orderId);
}

async function assertOrderParticipant(
  order: OrderWithRelations,
  userId: string,
): Promise<OrderMessageRole> {
  if (order.user_id === userId) return 'CUSTOMER';
  await assertProviderOwnsOrder(order, userId);
  return 'PROVIDER';
}

function toOrderMessage(row: OrderMessageRow, customerId: string | null): OrderMessage {
  return {
    id: row.id,
    orderId: row.order_id,
    senderId: row.sender_id,
    senderRole: row.sender_id === customerId ? 'CUSTOMER' : 'PROVIDER',
    body: row.body,
    createdAt: row.created_at,
  };
}

export async function listOrderMessages(userId: string, orderId: string): Promise<OrderMessage[]> {
  const order = await loadOrder(orderId);
  await assertOrderParticipant(order, userId);

  const { data, error } = await supabaseAdmin
    .from('order_messages')
    .select('id, order_id, sender_id, body, created_at')
    .eq('order_id', orderId)
    .order('created_at', { ascending: true });

  if (error) throw new AppError(500, 'MESSAGES_FETCH_FAILED', 'Could not load messages');
  return ((data ?? []) as OrderMessageRow[]).map((row) => toOrderMessage(row, order.user_id));
}

export async function createOrderMessage(
  userId: string,
  orderId: string,
  body: string,
): Promise<OrderMessage> {
  const order = await loadOrder(orderId);
  await assertOrderParticipant(order, userId);

  const { data, error } = await supabaseAdmin
    .from('order_messages')
    .insert({ order_id: orderId, sender_id: userId, body })
    .select('id, order_id, sender_id, body, created_at')
    .single();

  if (error || !data) {
    throw new AppError(500, 'MESSAGE_CREATE_FAILED', 'Could not send the message');
  }
  const message = toOrderMessage(data as OrderMessageRow, order.user_id);
  if (message.senderRole === 'PROVIDER') {
    void sendPushToUser(
      order.user_id,
      {
        title: `New message on order #${order.order_number}`,
        body: body.slice(0, 120),
        data: { orderId, type: 'order_message' },
      },
      'message',
    );
  } else if (order.printers?.provider_id) {
    void sendPushToProvider(
      order.printers.provider_id,
      {
        title: `Customer message on #${order.order_number}`,
        body: body.slice(0, 120),
        data: { orderId, type: 'order_message' },
      },
      'message',
    );
  }
  return message;
}

const REVIEWABLE_STATUSES: readonly OrderStatus[] = ['PICKED_UP', 'COMPLETED'];

export async function createOrderReview(
  userId: string,
  orderId: string,
  input: CreateReviewInput,
): Promise<ProviderReview> {
  const order = await loadOrder(orderId);
  if (order.user_id !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'Only the customer who placed this order can review it');
  }
  if (!REVIEWABLE_STATUSES.includes(order.status)) {
    throw new AppError(
      409,
      'ORDER_NOT_REVIEWABLE',
      'Orders can only be reviewed after pickup or completion',
    );
  }
  const providerId = order.provider?.id ?? order.printers?.provider_id;
  if (!providerId) {
    throw new AppError(404, 'PROVIDER_NOT_FOUND', 'Provider not found for this order');
  }

  const { data, error } = await supabaseAdmin
    .from('provider_reviews')
    .insert({
      order_id: orderId,
      provider_id: providerId,
      customer_id: userId,
      rating: input.rating,
      comment: input.comment,
    })
    .select('id, order_id, provider_id, customer_id, rating, comment, created_at')
    .single();

  if (error?.code === '23505') {
    throw new AppError(409, 'ALREADY_REVIEWED', 'You have already reviewed this order');
  }
  if (error || !data) {
    throw new AppError(500, 'REVIEW_CREATE_FAILED', 'Could not save the review');
  }

  const customer = await getCustomerContact(userId);
  return {
    id: data.id as string,
    orderId: data.order_id as string,
    providerId: data.provider_id as string,
    customerId: data.customer_id as string,
    customerName: customer?.fullName ?? null,
    rating: Number(data.rating),
    comment: String(data.comment ?? ''),
    createdAt: data.created_at as string,
  };
}
