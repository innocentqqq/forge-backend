import { afterEach, describe, expect, it } from '@jest/globals';
import {
  formatAvailability,
  formatDistanceAway,
  formatDistanceKm,
  formatMoney,
  hasFiniteDistance,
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
