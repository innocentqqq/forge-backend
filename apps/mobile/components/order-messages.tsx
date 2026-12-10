import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from '../lib/themed-style-sheet';
import { Icon, icons } from './icons';
import { Banner, Caption, LoadingView, MonoText, tabularFigures } from './ui';
import { api, USE_MOCK_API } from '../lib/api';
import {
  buildChatTimeline,
  formatChatClock,
  initialsFromName,
  quickRepliesForRole,
} from '../lib/chat-helpers';
import { fonts } from '../lib/fonts';
import { supabase } from '../lib/supabase';
import { colors, radius, sectionPalettes } from '../lib/theme';
import { useTheme } from '../lib/theme-context';
import type { OrderMessage, OrderMessageRole } from '../lib/types';

const FALLBACK_POLL_MS = 15000;
const MAX_MESSAGE_LEN = 2000;
const palette = sectionPalettes.messages;

/** Full-height per-order chat thread for customer and provider communication. */
export function OrderMessages({
  orderId,
  viewerRole,
  otherPartyName = viewerRole === 'PROVIDER' ? 'Customer' : 'Provider',
  priceSnapshot,
  onLiveChange,
}: {
  orderId: string;
  viewerRole: OrderMessageRole;
  otherPartyName?: string;
  priceSnapshot?: number | string | null;
  onLiveChange?: (live: boolean) => void;
}) {
  const { palette: themePalette } = useTheme();
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const timeline = useMemo(
    () => buildChatTimeline(messages, viewerRole),
    [messages, viewerRole],
  );
  const quickReplies = useMemo(
    () => quickRepliesForRole(viewerRole, priceSnapshot),
    [viewerRole, priceSnapshot],
  );
  const otherInitials = useMemo(
    () => initialsFromName(otherPartyName),
    [otherPartyName],
  );

  useEffect(() => {
    if (messages.length > 0) {
      requestAnimationFrame(() => {
        listRef.current?.scrollToEnd({ animated: true });
      });
    }
  }, [messages.length]);

  const load = useCallback(async () => {
    try {
      const result = await api.getOrderMessages(orderId);
      setMessages(result);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load messages');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const timer = setInterval(() => void load(), FALLBACK_POLL_MS);
      const channel =
        !USE_MOCK_API && orderId
          ? supabase
              .channel(`order-messages:${orderId}`)
              .on(
                'postgres_changes',
                {
                  event: 'INSERT',
                  schema: 'public',
                  table: 'order_messages',
                  filter: `order_id=eq.${orderId}`,
                },
                () => {
                  void load();
                },
              )
              .subscribe((status) => {
                onLiveChange?.(status === 'SUBSCRIBED');
              })
          : null;
      return () => {
        clearInterval(timer);
        onLiveChange?.(false);
        if (channel) {
          void supabase.removeChannel(channel);
        }
      };
    }, [load, orderId, onLiveChange]),
  );

  const send = async () => {
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setError('');
    try {
      const message = await api.sendOrderMessage(orderId, trimmed, viewerRole);
      setMessages((current) =>
        current.some((existing) => existing.id === message.id)
          ? current
          : [...current, message],
      );
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the message');
    } finally {
      setSending(false);
    }
  };

  const applyQuickReply = (body: string) => {
    setDraft(body);
    setError('');
    inputRef.current?.focus();
  };

  const canSend = draft.trim().length > 0 && !sending;

  return (
    <View style={styles.root}>
      {error ? (
        <View style={styles.bannerWrap}>
          <Banner message={error} />
        </View>
      ) : null}

      <View style={styles.threadWrap}>
        {loading ? (
          <LoadingView label="Loading messages…" />
        ) : messages.length === 0 ? (
          <View style={styles.emptyWrap}>
            <View style={styles.emptyIcon}>
              <Icon name={icons.chat} size={26} color={themePalette.accent} />
            </View>
            <Text style={styles.emptyTitle}>Start the conversation</Text>
            <Caption style={styles.emptyCopy}>
              {viewerRole === 'PROVIDER'
                ? 'Confirm the final print quote, share slicing notes, or coordinate pickup.'
                : 'Ask about print timing, filament color, final quote, or pickup details.'}
            </Caption>
          </View>
        ) : (
          <ScrollView
            ref={listRef}
            style={styles.thread}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            showsVerticalScrollIndicator={false}
          >
            {timeline.map((entry) => {
              const { message, mine, dateDivider, groupedWithPrev, groupedWithNext } = entry;
              return (
                <React.Fragment key={message.id}>
                  {dateDivider ? (
                    <View style={styles.dateRow}>
                      <View style={styles.datePill}>
                        <MonoText style={styles.dateText}>{dateDivider}</MonoText>
                      </View>
                    </View>
                  ) : null}

                  <View
                    style={[
                      styles.messageRow,
                      mine ? styles.messageRowMine : styles.messageRowOther,
                      groupedWithPrev ? styles.rowGrouped : styles.rowNewGroup,
                    ]}
                  >
                    {!mine ? (
                      <View style={styles.avatarSlot}>
                        {!groupedWithNext ? (
                          <View style={styles.miniAvatar}>
                            <Text style={styles.miniAvatarText}>{otherInitials}</Text>
                          </View>
                        ) : null}
                      </View>
                    ) : null}

                    <View style={[styles.bubbleColumn, mine && styles.bubbleColumnMine]}>
                      {!mine && !groupedWithPrev ? (
                        <Text style={styles.senderLabel}>{otherPartyName}</Text>
                      ) : null}
                      <View
                        style={[
                          styles.bubble,
                          mine ? styles.bubbleMine : styles.bubbleOther,
                          mine && !groupedWithNext && styles.tailMine,
                          !mine && !groupedWithNext && styles.tailOther,
                        ]}
                      >
                        <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>
                          {message.body}
                        </Text>
                        {!groupedWithNext ? (
                          <MonoText style={[styles.bubbleTime, mine && styles.bubbleTimeMine]}>
                            {formatChatClock(message.createdAt)}
                          </MonoText>
                        ) : null}
                      </View>
                    </View>
                  </View>
                </React.Fragment>
              );
            })}
          </ScrollView>
        )}
      </View>

      <View
        style={[
          styles.composerDock,
          { paddingBottom: Math.max(12, insets.bottom + 8) },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.quickRow}
        >
          {quickReplies.map((reply) => (
            <Pressable
              key={reply.label}
              accessibilityRole="button"
              accessibilityLabel={`Insert quick reply: ${reply.label}`}
              onPress={() => applyQuickReply(reply.body)}
              style={({ pressed }) => [styles.quickChip, pressed && styles.pressed]}
            >
              <Text style={styles.quickChipText}>{reply.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={[styles.inputPill, focused && styles.inputPillFocused]}>
          <TextInput
            ref={inputRef}
            value={draft}
            onChangeText={setDraft}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            multiline
            maxLength={MAX_MESSAGE_LEN}
            placeholder={
              viewerRole === 'PROVIDER'
                ? 'Message customer or confirm quote…'
                : 'Message provider about your print…'
            }
            placeholderTextColor={themePalette.muted}
            style={styles.textInput}
            editable={!sending}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send message"
            accessibilityState={{ disabled: !canSend, busy: sending }}
            disabled={!canSend}
            onPress={() => void send()}
            style={({ pressed }) => [
              styles.sendBtn,
              !canSend && styles.sendBtnDisabled,
              pressed && canSend && styles.pressed,
            ]}
          >
            {sending ? (
              <ActivityIndicator size="small" color={themePalette.onAccent} />
            ) : (
              <Icon
                name={icons.send}
                size={18}
                color={canSend ? themePalette.onAccent : themePalette.muted}
              />
            )}
          </Pressable>
        </View>

        {draft.length > 1500 ? (
          <MonoText style={styles.charCount}>
            {draft.length} / {MAX_MESSAGE_LEN}
          </MonoText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bannerWrap: { paddingHorizontal: 16, paddingTop: 10 },
  threadWrap: { flex: 1 },
  thread: { flex: 1 },
  list: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 16 },

  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 10,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: palette.soft,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontFamily: fonts.display,
    fontSize: 18,
    lineHeight: 24,
    color: colors.text,
    textAlign: 'center',
  },
  emptyCopy: {
    textAlign: 'center',
    lineHeight: 19,
  },

  dateRow: {
    alignItems: 'center',
    marginVertical: 12,
  },
  datePill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dateText: {
    fontSize: 10,
    lineHeight: 14,
    color: colors.muted,
    letterSpacing: 0.4,
    ...tabularFigures,
  },

  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  messageRowMine: { justifyContent: 'flex-end' },
  messageRowOther: { justifyContent: 'flex-start' },
  rowNewGroup: { marginTop: 10 },
  rowGrouped: { marginTop: 3 },

  avatarSlot: {
    width: 28,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  miniAvatar: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: palette.soft,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniAvatarText: {
    fontFamily: fonts.monoBold,
    fontSize: 10,
    lineHeight: 13,
    color: palette.ink,
  },

  bubbleColumn: {
    maxWidth: '78%',
    alignItems: 'flex-start',
    gap: 3,
  },
  bubbleColumnMine: {
    alignItems: 'flex-end',
  },
  senderLabel: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    lineHeight: 14,
    color: colors.muted,
    marginLeft: 4,
  },

  bubble: {
    borderRadius: 18,
    paddingHorizontal: 13,
    paddingVertical: 9,
    gap: 4,
  },
  bubbleOther: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubbleMine: {
    backgroundColor: colors.accent,
  },
  tailMine: {
    borderBottomRightRadius: 4,
  },
  tailOther: {
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  bubbleTextMine: {
    color: colors.onAccent,
  },
  bubbleTime: {
    fontSize: 10,
    lineHeight: 13,
    color: colors.muted,
    alignSelf: 'flex-end',
    ...tabularFigures,
  },
  bubbleTimeMine: {
    color: colors.onAccent,
    opacity: 0.78,
  },

  composerDock: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
    gap: 9,
  },
  quickRow: {
    paddingHorizontal: 14,
    gap: 8,
  },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: palette.soft,
    borderWidth: 1,
    borderColor: palette.border,
  },
  quickChipText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    lineHeight: 16,
    color: palette.ink,
  },

  inputPill: {
    marginHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
  },
  inputPillFocused: {
    borderColor: colors.accent,
  },
  textInput: {
    flex: 1,
    minHeight: 34,
    maxHeight: 112,
    paddingTop: 6,
    paddingBottom: 6,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: colors.surfaceSubtle,
  },
  pressed: { opacity: 0.8 },
  charCount: {
    fontSize: 10,
    lineHeight: 13,
    color: colors.muted,
    textAlign: 'right',
    paddingHorizontal: 20,
    ...tabularFigures,
  },
});
