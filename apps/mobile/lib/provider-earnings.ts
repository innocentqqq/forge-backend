import { normalizePaymentMethod } from './format';
import type { MarketplaceOrder } from './marketplace-types';
import type { OrderStatus } from './types';

const MONTH_NAMES = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

const AWAITING_HANDOFF_STATUSES: readonly OrderStatus[] = [
  'READY_FOR_PICKUP',
  'PICKED_UP',
];

const IN_PROGRESS_STATUSES: readonly OrderStatus[] = [
  'PENDING_ACCEPTANCE',
  'CONFIRMED',
  'IN_QUEUE',
  'PRINTING',
];

export interface EarningsMonthBar {
  month: string;
  amount: number;
  height: number;
}

export interface PaymentMethodBreakdown {
  cash: number;
  cashCount: number;
  promptPay: number;
  promptPayCount: number;
}

export interface ProviderEarningsSummary {
  /** Total billable value of orders placed in the current calendar month. */
  monthly: number;
  /** Number of non-declined, non-cancelled orders in the current month. */
  monthlyCount: number;
  /** Month-over-month percentage change vs. previous calendar month, or null when previous month was 0. */
  growthPct: number | null;
  /** Direct payments received on completed orders (Cash on pickup + PromptPay). */
  collected: number;
  /** Value of printed orders waiting for pickup or provider handoff confirmation. */
  awaitingPickup: number;
  /** Estimated value of active orders still pending, queued, or printing. */
  inProgress: number;
  /** Count of orders marked COMPLETED by the provider. */
  completedCount: number;
  /** Collected revenue broken down by how customers paid directly at handoff. */
  byMethod: PaymentMethodBreakdown;
  /** Six-month revenue series ending on the current month. */
  chart: EarningsMonthBar[];
  /** Most recent completed or ready-for-pickup orders for the earnings ledger. */
  recentLedger: MarketplaceOrder[];
}

function sameMonth(date: Date, year: number, month: number): boolean {
  return date.getFullYear() === year && date.getMonth() === month;
}

function orderAmount(order: MarketplaceOrder): number {
  const value = Number(order.price_snapshot ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function sumOrders(items: readonly MarketplaceOrder[]): number {
  return items.reduce((total, order) => total + orderAmount(order), 0);
}

/**
 * Summarizes direct-to-provider earnings from marketplace orders.
 *
 * Customers pay providers directly at handoff via Cash on pickup or PromptPay
 * (Forge does not hold funds or process payouts), so earnings are grouped by
 * fulfillment/collection state and direct payment method.
 */
export function summarizeProviderEarnings(
  orders: readonly MarketplaceOrder[],
  now: Date = new Date(),
): ProviderEarningsSummary {
  const billable = orders.filter(
    (order) => order.status !== 'DECLINED' && order.status !== 'CANCELLED',
  );

  const thisMonth = billable.filter((order) =>
    sameMonth(new Date(order.created_at), now.getFullYear(), now.getMonth()),
  );
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonth = billable.filter((order) =>
    sameMonth(new Date(order.created_at), prevDate.getFullYear(), prevDate.getMonth()),
  );

  const completed = billable.filter((order) => order.status === 'COMPLETED');
  const awaitingPickup = billable.filter((order) =>
    AWAITING_HANDOFF_STATUSES.includes(order.status),
  );
  const inProgress = billable.filter((order) =>
    IN_PROGRESS_STATUSES.includes(order.status),
  );

  const byMethod: PaymentMethodBreakdown = {
    cash: 0,
    cashCount: 0,
    promptPay: 0,
    promptPayCount: 0,
  };
  for (const order of completed) {
    const amount = orderAmount(order);
    if (normalizePaymentMethod(order.payment_method) === 'PROMPTPAY') {
      byMethod.promptPay += amount;
      byMethod.promptPayCount += 1;
    } else {
      byMethod.cash += amount;
      byMethod.cashCount += 1;
    }
  }

  const monthly = sumOrders(thisMonth);
  const prevMonthTotal = sumOrders(prevMonth);
  const growthPct =
    prevMonthTotal > 0 ? ((monthly - prevMonthTotal) / prevMonthTotal) * 100 : null;

  const months = Array.from({ length: 6 }, (_, idx) => {
    const target = new Date(now.getFullYear(), now.getMonth() - (5 - idx), 1);
    const amount = sumOrders(
      billable.filter((order) =>
        sameMonth(new Date(order.created_at), target.getFullYear(), target.getMonth()),
      ),
    );
    return { month: MONTH_NAMES[target.getMonth()], amount };
  });
  const maxAmount = Math.max(...months.map((m) => m.amount), 1);
  const chart: EarningsMonthBar[] = months.map((m) => ({
    month: m.month,
    amount: m.amount,
    height: m.amount > 0 ? Math.max(0.12, m.amount / maxAmount) : 0.04,
  }));

  const recentLedger = billable
    .filter(
      (order) =>
        order.status === 'COMPLETED' || AWAITING_HANDOFF_STATUSES.includes(order.status),
    )
    .sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    )
    .slice(0, 10);

  return {
    monthly,
    monthlyCount: thisMonth.length,
    growthPct,
    collected: sumOrders(completed),
    awaitingPickup: sumOrders(awaitingPickup),
    inProgress: sumOrders(inProgress),
    completedCount: completed.length,
    byMethod,
    chart,
    recentLedger,
  };
}
