import type { OrderStatus, PaymentMethod } from './types';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH_ON_PICKUP: 'Cash on pickup',
  PROMPTPAY: 'PromptPay',
};

export function normalizePaymentMethod(
  method: PaymentMethod | string | null | undefined,
): PaymentMethod {
  return method === 'PROMPTPAY' ? 'PROMPTPAY' : 'CASH_ON_PICKUP';
}

export function formatPaymentMethod(
  method: PaymentMethod | string | null | undefined,
): string {
  return PAYMENT_METHOD_LABELS[normalizePaymentMethod(method)];
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  CONFIRMED: 'Confirmed',
  IN_QUEUE: 'In queue',
  PRINTING: 'Printing',
  READY_FOR_PICKUP: 'Ready for pickup',
  PICKED_UP: 'Picked up',
  COMPLETED: 'Completed',
  PENDING_ACCEPTANCE: 'Pending acceptance',
  DECLINED: 'Declined',
  CANCELLED: 'Cancelled',
};

export type StatusTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export function statusTone(status: OrderStatus): StatusTone {
  switch (status) {
    case 'READY_FOR_PICKUP':
    case 'PICKED_UP':
    case 'COMPLETED':
      return 'success';
    case 'PRINTING':
      return 'info';
    case 'IN_QUEUE':
      return 'warning';
    case 'PENDING_ACCEPTANCE':
      return 'warning';
    case 'DECLINED':
    case 'CANCELLED':
      return 'danger';
    default:
      return 'neutral';
  }
}

/** Customer-facing greeting that follows the device clock. */
export function timeBasedGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return "Good morning.";
  if (hour < 18) return "Good afternoon.";
  return "Good evening.";
}

export function formatMoney(value: number | string): string {
  const amount = typeof value === 'string' ? Number(value) : value;
  return `฿${amount.toFixed(2)}`;
}

/**
 * API distance fields are nullable, but older/cached rows can also omit them
 * entirely. Keep every distance render behind these guards so `.toFixed()`
 * cannot crash on `undefined`, `null` or a non-finite number.
 */
export function hasFiniteDistance(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Short form for stat cards: `2.4 km`, or `—` when unavailable. */
export function formatDistanceKm(value: unknown): string {
  return hasFiniteDistance(value) ? `${value.toFixed(1)} km` : '—';
}

/** Sentence form for cards: `2.4 km away`, or a clear fallback. */
export function formatDistanceAway(value: unknown): string {
  return hasFiniteDistance(value) ? `${value.toFixed(1)} km away` : 'Distance unavailable';
}

/**
 * Maker profiles receive several availability strings from the legacy printer
 * data. Normalise the positive ones so the public profile reads consistently.
 */
export function formatAvailability(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  const normalized = value.trim().toUpperCase();
  if (
    normalized.includes('AVAILABLE') ||
    normalized.includes('ACCEPT') ||
    normalized.includes('OPEN')
  ) {
    return 'AVAILABLE';
  }
  return value.trim();
}

export function formatDate(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
