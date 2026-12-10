import { formatMoney } from './format';
import type { OrderMessage, OrderMessageRole } from './types';

export interface QuickReplyChip {
  label: string;
  body: string;
}

export interface ChatTimelineEntry {
  message: OrderMessage;
  mine: boolean;
  /** Non-null when a new calendar day starts before this message. */
  dateDivider: string | null;
  /** True when the previous message was from the same sender within 5 minutes on the same day. */
  groupedWithPrev: boolean;
  /** True when the next message is from the same sender within 5 minutes on the same day. */
  groupedWithNext: boolean;
}

const GROUP_WINDOW_MS = 5 * 60 * 1000;

export function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'F';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

export function formatChatClock(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatChatDayLabel(value: string, now: Date = new Date()): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}

function calendarDayKey(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/**
 * Decorates a chronological list of order messages with calendar day dividers
 * and same-sender grouping flags for speech-bubble tails and spacing.
 */
export function buildChatTimeline(
  messages: readonly OrderMessage[],
  viewerRole: OrderMessageRole,
  now: Date = new Date(),
): ChatTimelineEntry[] {
  return messages.map((message, index) => {
    const prev = index > 0 ? messages[index - 1] : undefined;
    const next = index < messages.length - 1 ? messages[index + 1] : undefined;

    const curDay = calendarDayKey(message.createdAt);
    const prevDay = prev ? calendarDayKey(prev.createdAt) : '';
    const nextDay = next ? calendarDayKey(next.createdAt) : '';

    const curMs = Date.parse(message.createdAt);
    const prevMs = prev ? Date.parse(prev.createdAt) : Number.NaN;
    const nextMs = next ? Date.parse(next.createdAt) : Number.NaN;

    const groupedWithPrev = Boolean(
      prev &&
        prev.senderRole === message.senderRole &&
        curDay === prevDay &&
        Number.isFinite(curMs) &&
        Number.isFinite(prevMs) &&
        Math.abs(curMs - prevMs) <= GROUP_WINDOW_MS,
    );

    const groupedWithNext = Boolean(
      next &&
        next.senderRole === message.senderRole &&
        curDay === nextDay &&
        Number.isFinite(curMs) &&
        Number.isFinite(nextMs) &&
        Math.abs(nextMs - curMs) <= GROUP_WINDOW_MS,
    );

    return {
      message,
      mine: message.senderRole === viewerRole,
      dateDivider: curDay && curDay !== prevDay ? formatChatDayLabel(message.createdAt, now) : null,
      groupedWithPrev,
      groupedWithNext,
    };
  });
}

/**
 * Role-aware quick-reply suggestions tailored to Forge's 3D print handoff & quote flow.
 */
export function quickRepliesForRole(
  viewerRole: OrderMessageRole,
  priceSnapshot?: number | string | null,
): QuickReplyChip[] {
  const quoteLabel =
    priceSnapshot !== undefined && priceSnapshot !== null && Number.isFinite(Number(priceSnapshot))
      ? formatMoney(priceSnapshot)
      : null;

  if (viewerRole === 'PROVIDER') {
    return [
      {
        label: quoteLabel ? `Confirm quote (${quoteLabel})` : 'Confirm final quote',
        body: quoteLabel
          ? `Hi! I reviewed your 3D file and confirm the final quote at ${quoteLabel}.`
          : 'Hi! I reviewed your 3D file and can confirm the final quote.',
      },
      {
        label: 'Printing now',
        body: 'Quick update — your model is on the printer now!',
      },
      {
        label: 'Ready for pickup',
        body: 'Your print is finished and ready for pickup. What time works best for you?',
      },
      {
        label: 'Ask pickup time',
        body: 'When would you like to come pick up your print?',
      },
    ];
  }

  return [
    {
      label: 'Confirm quote?',
      body: 'Hi! Could you confirm the final quote for this print?',
    },
    {
      label: 'Ready time?',
      body: 'Hi! Roughly what time will the print be ready for pickup?',
    },
    {
      label: 'On my way',
      body: 'I’m on my way to pick up the print now!',
    },
    {
      label: 'Ask about settings',
      body: 'Hi! Quick question about the filament color and infill settings.',
    },
  ];
}
