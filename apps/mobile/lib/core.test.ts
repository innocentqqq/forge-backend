import { afterEach, describe, expect, it } from '@jest/globals';
import {
  formatAvailability,
  formatDistanceAway,
  formatDistanceKm,
  formatMoney,
  formatPaymentMethod,
  hasFiniteDistance,
  normalizePaymentMethod,
  statusTone,
} from './format';
import {
  nextProviderAction,
  ORDER_POLL_COMPLETE_STATUSES,
  ORDER_STAGES,
  progressForStatus,
} from './order-status';
import {
  applyThemeMode,
  DARK_PALETTE,
  LIGHT_PALETTE,
  resolveThemedColor,
  sectionPalettes,
} from './theme';
import { buildPromptPayPayload, crc16Ccitt, normalizePromptPayPhone } from './promptpay';
import { toByteArray } from 'base64-js';
import { summarizeProviderEarnings } from './provider-earnings';
import { generateMockAiStl } from './mock-ai-model';
import {
  encodeRgbaToPng,
  renderPositionsToThumbnailDataUri,
} from './thumbnail-rasterizer';
import {
  buildChatTimeline,
  formatChatDayLabel,
  initialsFromName,
  quickRepliesForRole,
} from './chat-helpers';
import { resolveFilamentModelColor } from './filament-colors';
import type { MarketplaceOrder } from './marketplace-types';

describe('format helpers', () => {
  it('formats Thai Baht currency safely', () => {
    expect(formatMoney(12.5)).toBe('฿12.50');
    expect(formatMoney('0')).toBe('฿0.00');
  });

  it('guards non-finite and missing distances', () => {
    expect(hasFiniteDistance(2.4)).toBe(true);
    expect(hasFiniteDistance(null)).toBe(false);
    expect(hasFiniteDistance(Number.NaN)).toBe(false);
    expect(formatDistanceKm(1.26)).toBe('1.3 km');
    expect(formatDistanceKm(null)).toBe('—');
    expect(formatDistanceAway(0.5)).toBe('0.5 km away');
    expect(formatDistanceAway(undefined)).toBe('Distance unavailable');
  });

  it('normalizes provider availability strings and order tones', () => {
    expect(formatAvailability('Accepting orders · 5 slots')).toBe('AVAILABLE');
    expect(formatAvailability('Currently closed')).toBe('Currently closed');
    expect(formatAvailability('')).toBeNull();
    expect(statusTone('DECLINED')).toBe('danger');
    expect(statusTone('CANCELLED')).toBe('danger');
    expect(statusTone('COMPLETED')).toBe('success');
  });
});

describe('order-status state helpers', () => {
  it('defines the 7-stage happy-path timeline and terminal poll statuses', () => {
    expect(ORDER_STAGES).toHaveLength(7);
    expect(ORDER_STAGES[0]).toBe('PENDING_ACCEPTANCE');
    expect(ORDER_STAGES[ORDER_STAGES.length - 1]).toBe('COMPLETED');
    expect(ORDER_POLL_COMPLETE_STATUSES).toEqual(['COMPLETED', 'DECLINED', 'CANCELLED']);
  });

  it('maps status transitions for providers accurately', () => {
    expect(nextProviderAction('PENDING_ACCEPTANCE')?.next).toBe('CONFIRMED');
    expect(nextProviderAction('CONFIRMED')?.next).toBe('IN_QUEUE');
    expect(nextProviderAction('IN_QUEUE')?.next).toBe('PRINTING');
    expect(nextProviderAction('PRINTING')?.next).toBe('READY_FOR_PICKUP');
    expect(nextProviderAction('READY_FOR_PICKUP')?.next).toBeUndefined();
    expect(nextProviderAction('PICKED_UP')?.next).toBe('COMPLETED');
    expect(nextProviderAction('COMPLETED')).toBeNull();
    expect(nextProviderAction('CANCELLED')).toBeNull();
  });

  it('computes expected progress values for statuses', () => {
    expect(progressForStatus('CONFIRMED')).toBe(0);
    expect(progressForStatus('PRINTING', 0)).toBe(10);
    expect(progressForStatus('PRINTING', 65)).toBe(65);
    expect(progressForStatus('READY_FOR_PICKUP')).toBe(100);
    expect(progressForStatus('COMPLETED')).toBe(100);
  });
});

describe('theme dark-mode color resolution', () => {
  afterEach(() => {
    applyThemeMode('light');
  });

  it('resolves both core palette and sectionPalettes literals in Dark Mode', () => {
    applyThemeMode('light');
    const lightOrdersSoft = sectionPalettes.orders.soft;
    const lightOrdersBorder = sectionPalettes.orders.border;
    const lightOrdersInk = sectionPalettes.orders.ink;

    applyThemeMode('dark');
    expect(resolveThemedColor(LIGHT_PALETTE.bg, 'background')).toBe(DARK_PALETTE.bg);
    expect(resolveThemedColor(LIGHT_PALETTE.text, 'text')).toBe(DARK_PALETTE.text);
    expect(resolveThemedColor(lightOrdersSoft, 'background')).toBe(sectionPalettes.orders.soft);
    expect(resolveThemedColor(lightOrdersBorder, 'border')).toBe(sectionPalettes.orders.border);
    expect(resolveThemedColor(lightOrdersInk, 'text')).toBe(sectionPalettes.orders.ink);
    expect(resolveThemedColor(lightOrdersSoft, 'background')).not.toBe(lightOrdersSoft);
  });
});

describe('PromptPay EMVCo QR payload generator', () => {
  it('normalizes Thai phone formats and rejects non-Thai numbers', () => {
    expect(normalizePromptPayPhone('081-234-5678')).toBe('0066812345678');
    expect(normalizePromptPayPhone('+66 81 234 5678')).toBe('0066812345678');
    expect(normalizePromptPayPhone('12345')).toBeNull();
  });

  it('builds a valid EMVCo payload with THB currency, amount, and CRC-16 checksum', () => {
    const payload = buildPromptPayPayload('081-234-5678', 125.5);
    expect(payload).not.toBeNull();
    expect(payload).toContain('A000000677010111');
    expect(payload).toContain('0066812345678');
    expect(payload).toContain('5303764'); // THB
    expect(payload).toContain('5406125.50'); // Amount
    const bodyWithoutCrc = payload!.slice(0, -4);
    const crc = payload!.slice(-4);
    expect(crc).toBe(crc16Ccitt(bodyWithoutCrc));
  });
});

function makeOrder(overrides: Partial<MarketplaceOrder>): MarketplaceOrder {
  return {
    id: 'ord-1',
    order_number: 'FG-1001',
    user_id: 'user-1',
    modelId: 'model-1',
    printer_id: 'printer-1',
    material: 'PLA',
    quality: 'STANDARD',
    infill: 20,
    quantity: 1,
    price_snapshot: 100,
    status: 'COMPLETED',
    progress: 100,
    eta: null,
    created_at: '2026-12-05T10:00:00.000Z',
    updated_at: '2026-12-05T12:00:00.000Z',
    ...overrides,
  };
}

describe('provider direct-payment earnings summary', () => {
  it('formats payment methods with Cash on pickup as the safe fallback', () => {
    expect(normalizePaymentMethod('PROMPTPAY')).toBe('PROMPTPAY');
    expect(normalizePaymentMethod('CASH_ON_PICKUP')).toBe('CASH_ON_PICKUP');
    expect(normalizePaymentMethod(undefined)).toBe('CASH_ON_PICKUP');
    expect(formatPaymentMethod('PROMPTPAY')).toBe('PromptPay');
    expect(formatPaymentMethod('CASH_ON_PICKUP')).toBe('Cash on pickup');
    expect(formatPaymentMethod(null)).toBe('Cash on pickup');
  });

  it('separates collected, awaiting pickup, and in-progress revenue and splits collected by payment method', () => {
    const now = new Date('2026-12-09T12:00:00.000Z');
    const orders: MarketplaceOrder[] = [
      makeOrder({
        id: '1',
        order_number: 'FG-1001',
        status: 'COMPLETED',
        payment_method: 'CASH_ON_PICKUP',
        price_snapshot: 200,
        created_at: '2026-12-08T10:00:00.000Z',
      }),
      makeOrder({
        id: '2',
        order_number: 'FG-1002',
        status: 'COMPLETED',
        payment_method: 'PROMPTPAY',
        price_snapshot: 150,
        created_at: '2026-12-07T10:00:00.000Z',
      }),
      makeOrder({
        id: '3',
        order_number: 'FG-1003',
        status: 'READY_FOR_PICKUP',
        payment_method: 'PROMPTPAY',
        price_snapshot: 80,
        created_at: '2026-12-09T09:00:00.000Z',
      }),
      makeOrder({
        id: '4',
        order_number: 'FG-1004',
        status: 'PICKED_UP',
        payment_method: 'CASH_ON_PICKUP',
        price_snapshot: 70,
        created_at: '2026-12-09T08:00:00.000Z',
      }),
      makeOrder({
        id: '5',
        order_number: 'FG-1005',
        status: 'PRINTING',
        payment_method: 'PROMPTPAY',
        price_snapshot: 120,
        created_at: '2026-12-09T07:00:00.000Z',
      }),
      makeOrder({
        id: '6',
        order_number: 'FG-1006',
        status: 'CANCELLED',
        payment_method: 'CASH_ON_PICKUP',
        price_snapshot: 500,
        created_at: '2026-12-06T10:00:00.000Z',
      }),
      makeOrder({
        id: '7',
        order_number: 'FG-0999',
        status: 'COMPLETED',
        payment_method: 'CASH_ON_PICKUP',
        price_snapshot: 310,
        created_at: '2026-11-15T10:00:00.000Z',
      }),
    ];

    const summary = summarizeProviderEarnings(orders, now);

    // December billable: 200 + 150 + 80 + 70 + 120 = 620 (cancelled excluded)
    expect(summary.monthly).toBe(620);
    expect(summary.monthlyCount).toBe(5);
    // Previous month was 310 -> +100% growth
    expect(summary.growthPct).toBeCloseTo(100, 5);

    // Collected = COMPLETED only (200 + 150 + 310 = 660)
    expect(summary.collected).toBe(660);
    expect(summary.completedCount).toBe(3);

    // Awaiting pickup & handoff = READY_FOR_PICKUP (80) + PICKED_UP (70) = 150
    expect(summary.awaitingPickup).toBe(150);

    // In progress = PRINTING (120)
    expect(summary.inProgress).toBe(120);

    // Payment method breakdown covers collected (COMPLETED) orders
    expect(summary.byMethod).toEqual({
      cash: 510,
      cashCount: 2,
      promptPay: 150,
      promptPayCount: 1,
    });

    // Recent ledger includes completed + awaiting handoff, sorted newest first
    expect(summary.recentLedger.map((o) => o.id)).toEqual(['3', '4', '1', '2', '7']);
    expect(summary.chart).toHaveLength(6);
    expect(summary.chart[5]?.month).toBe('DEC');
    expect(summary.chart[5]?.amount).toBe(620);
  });
});

describe('mock AI 3D model generator', () => {
  it('generates a valid base64 STL preview and supports refinement prompts', () => {
    const initial = generateMockAiStl({ prompt: 'Desk phone stand' });
    expect(initial.fileName).toBe('angled-phone-stand.stl');
    expect(initial.viewUrl.startsWith('data:model/stl;base64,')).toBe(true);
    expect(initial.triangleCount).toBeGreaterThan(20);
    expect(initial.volumeCm3).toBeGreaterThan(10);

    const taller = generateMockAiStl({
      prompt: 'Make it taller',
      previousSpec: initial.design,
    });
    expect(taller.boundingBox.z).toBeGreaterThan(initial.boundingBox.z);
  });
});

describe('3D model PNG thumbnail renderer', () => {
  it('encodes valid PNG bytes with standard signature and IHDR/IDAT/IEND chunks', () => {
    const rgba = new Uint8Array(4 * 4 * 4).fill(200);
    const png = encodeRgbaToPng(4, 4, rgba);
    expect(Array.from(png.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const ascii = String.fromCharCode(...png);
    expect(ascii).toContain('IHDR');
    expect(ascii).toContain('IDAT');
    expect(ascii).toContain('IEND');
  });

  it('rasterizes a 3D mesh into a shaded PNG data URI', () => {
    // Simple 3D pyramid (4 triangular faces)
    const positions = new Float32Array([
      -10, -10, 0, 10, -10, 0, 0, 0, 20,
      10, -10, 0, 10, 10, 0, 0, 0, 20,
      10, 10, 0, -10, 10, 0, 0, 0, 20,
      -10, 10, 0, -10, -10, 0, 0, 0, 20,
    ]);
    const uri = renderPositionsToThumbnailDataUri(positions, null, 'light', 64);

    expect(uri.startsWith('data:image/png;base64,')).toBe(true);
    const bytes = toByteArray(uri.slice('data:image/png;base64,'.length));
    expect(Array.from(bytes.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(bytes.byteLength).toBeGreaterThan(1000);
  });
});

describe('order chat timeline and quick-reply helpers', () => {
  it('computes clean initials and relative day labels', () => {
    const now = new Date('2026-12-09T14:00:00.000Z');
    expect(initialsFromName('Pocket Prints')).toBe('PP');
    expect(initialsFromName('Alex')).toBe('AL');
    expect(initialsFromName('   ')).toBe('F');
    expect(formatChatDayLabel('2026-12-09T10:00:00.000Z', now)).toBe('Today');
    expect(formatChatDayLabel('2026-12-08T10:00:00.000Z', now)).toBe('Yesterday');
  });

  it('groups consecutive same-sender messages within 5 minutes and inserts date dividers', () => {
    const now = new Date('2026-12-09T14:00:00.000Z');
    const entries = buildChatTimeline(
      [
        {
          id: '1',
          orderId: 'o1',
          senderId: 'u1',
          senderRole: 'CUSTOMER',
          body: 'Hi!',
          createdAt: '2026-12-08T10:00:00.000Z',
        },
        {
          id: '2',
          orderId: 'o1',
          senderId: 'u1',
          senderRole: 'CUSTOMER',
          body: 'Is PLA white available?',
          createdAt: '2026-12-08T10:02:00.000Z',
        },
        {
          id: '3',
          orderId: 'o1',
          senderId: 'u2',
          senderRole: 'PROVIDER',
          body: 'Yes, printing now!',
          createdAt: '2026-12-09T09:00:00.000Z',
        },
      ],
      'CUSTOMER',
      now,
    );

    expect(entries[0]?.dateDivider).toBe('Yesterday');
    expect(entries[0]?.groupedWithPrev).toBe(false);
    expect(entries[0]?.groupedWithNext).toBe(true);
    expect(entries[1]?.dateDivider).toBeNull();
    expect(entries[1]?.groupedWithPrev).toBe(true);
    expect(entries[1]?.groupedWithNext).toBe(false);
    expect(entries[2]?.dateDivider).toBe('Today');
    expect(entries[2]?.mine).toBe(false);
  });

  it('generates role-appropriate quick replies including the quote for providers', () => {
    const providerChips = quickRepliesForRole('PROVIDER', 120);
    expect(providerChips[0]?.label).toContain('฿120.00');
    expect(providerChips[0]?.body).toContain('฿120.00');

    const customerChips = quickRepliesForRole('CUSTOMER', 120);
    expect(customerChips.length).toBeGreaterThanOrEqual(3);
    expect(customerChips[0]?.body.toLowerCase()).toContain('quote');
  });
});

describe('filament 3D material colors', () => {
  it('resolves named swatches and hex values cleanly', () => {
    expect(resolveFilamentModelColor('Red')).toBe('#E03131');
    expect(resolveFilamentModelColor('white')).toBe('#E4E9F2');
    expect(resolveFilamentModelColor('Black')).toBe('#2A313C');
    expect(resolveFilamentModelColor('#123456')).toBe('#123456');
    expect(resolveFilamentModelColor(undefined)).toBeUndefined();
  });
});
