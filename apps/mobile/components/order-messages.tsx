import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { api, USE_MOCK_API } from '../lib/api';
import { supabase } from '../lib/supabase';
import type { OrderMessage, OrderMessageRole } from '../lib/types';
import { colors, radius } from '../lib/theme';
import {
  Banner,
  Body,
  Button,
  Card,
  EmptyView,
  LoadingView,
  MonoText,
  TextField,
  tabularFigures,
} from './ui';

const FALLBACK_POLL_MS = 15000;

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Shared per-order chat thread for customer tracking and provider job screens. */
export function OrderMessages({
  orderId,
  viewerRole,
}: {
  orderId: string;
  viewerRole: OrderMessageRole;
}) {
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const listRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (messages.length > 0) {
      listRef.current?.scrollToEnd({ animated: true });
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
              .subscribe()
          : null;
      return () => {
        clearInterval(timer);
        if (channel) {
          void supabase.removeChannel(channel);
        }
      };
    }, [load, orderId]),
  );

  const send = async () => {
    if (!draft.trim()) return;
    setSending(true);
    setError('');
    try {
      const message = await api.sendOrderMessage(orderId, draft, viewerRole);
      setMessages((current) => [...current, message]);
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the message');
    } finally {
      setSending(false);
    }
  };

  return (
    <Card style={styles.container}>
      {error ? <Banner message={error} /> : null}
      {loading ? (
        <LoadingView label="Loading messages…" />
      ) : messages.length === 0 ? (
        <EmptyView
          title="No messages yet"
          message="Send a note about the print, pickup time, or anything the other party should know."
        />
      ) : (
        <ScrollView
          ref={listRef}
          style={styles.thread}
          contentContainerStyle={styles.list}
          nestedScrollEnabled
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          showsVerticalScrollIndicator={false}
        >
          {messages.map((item) => {
            const mine = item.senderRole === viewerRole;
            return (
              <View key={item.id} style={[styles.bubbleRow, mine && styles.bubbleRowMine]}>
                <View style={[styles.bubble, mine && styles.bubbleMine]}>
                  <Body style={[styles.bubbleText, mine && styles.bubbleTextMine]}>
                    {item.body}
                  </Body>
                  <MonoText style={[styles.bubbleTime, mine && styles.bubbleTimeMine]}>
                    {formatTime(item.createdAt)}
                  </MonoText>
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}

      <View style={styles.composer}>
        <TextField
          label="Message"
          value={draft}
          onChangeText={setDraft}
          multiline
          placeholder="Write a message…"
          style={styles.input}
        />
        <Button
          title="Send"
          onPress={() => void send()}
          loading={sending}
          disabled={!draft.trim()}
          size="sm"
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  container: { minHeight: 360, gap: 10 },
  thread: { maxHeight: 340 },
  list: { gap: 8, paddingBottom: 6 },
  bubbleRow: { flexDirection: 'row', justifyContent: 'flex-start' },
  bubbleRowMine: { justifyContent: 'flex-end' },
  bubble: {
    maxWidth: '82%',
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 3,
  },
  bubbleMine: { backgroundColor: colors.accent, borderColor: colors.accent },
  bubbleText: { fontSize: 13, lineHeight: 18, color: colors.text },
  bubbleTextMine: { color: colors.onAccent },
  bubbleTime: {
    fontSize: 10,
    lineHeight: 14,
    color: colors.muted,
    ...tabularFigures,
  },
  bubbleTimeMine: { color: colors.onAccent, opacity: 0.8 },
  composer: { gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
  input: { minHeight: 64, textAlignVertical: 'top' },
});
