import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import { StyleSheet } from '../../lib/themed-style-sheet';
import { Icon, icons } from '../../components/icons';
import { OrderMessages } from '../../components/order-messages';
import {
  BackButton,
  Badge,
  Banner,
  LoadingView,
  MonoText,
  Screen,
  tabularFigures,
} from '../../components/ui';
import { api } from '../../lib/api';
import { initialsFromName } from '../../lib/chat-helpers';
import { fonts } from '../../lib/fonts';
import {
  formatMoney,
  formatPaymentMethod,
  STATUS_LABELS,
  statusTone,
} from '../../lib/format';
import type { MarketplaceOrder } from '../../lib/marketplace-types';
import { colors, radius, sectionPalettes, touchTarget } from '../../lib/theme';
import { useTheme } from '../../lib/theme-context';
import type { OrderMessageRole } from '../../lib/types';

const palette = sectionPalettes.messages;

function telUri(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

export default function OrderMessagesScreen() {
  const { orderId, role } = useLocalSearchParams<{ orderId: string; role?: string }>();
  const router = useRouter();
  const { palette: themePalette } = useTheme();
  const viewerRole: OrderMessageRole = role === 'provider' ? 'PROVIDER' : 'CUSTOMER';
  const [order, setOrder] = useState<MarketplaceOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [live, setLive] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getMarketplaceOrder(orderId)
      .then((result) => {
        if (active) setOrder(result);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load the order');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  const contact =
    viewerRole === 'PROVIDER'
      ? {
          name: order?.customer?.fullName ?? 'Customer',
          phone: order?.customer?.phone ?? null,
          detail: 'Customer',
        }
      : {
          name: order?.provider?.displayName ?? 'Service provider',
          phone: order?.provider?.phone ?? null,
          detail: order?.provider?.pickupArea ?? 'Print provider',
        };

  const initials = initialsFromName(contact.name);

  const call = async () => {
    if (!contact.phone) {
      Alert.alert(
        'Phone unavailable',
        viewerRole === 'CUSTOMER'
          ? 'The provider’s phone number is shared once the order is accepted.'
          : 'This customer has not added a phone number to their profile yet.',
      );
      return;
    }
    try {
      await Linking.openURL(telUri(contact.phone));
    } catch {
      Alert.alert('Cannot call', `Your device could not open ${contact.phone}.`);
    }
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <Screen edges={['top', 'left', 'right']}>
      <View style={styles.chatHeader}>
        <BackButton onPress={goBack} />

        <View style={styles.headerIdentity}>
          <View style={styles.headerAvatar}>
            <Text style={styles.headerAvatarText}>{initials}</Text>
          </View>
          <View style={styles.headerCopy}>
            <View style={styles.nameRow}>
              <Text style={styles.headerName} numberOfLines={1}>
                {contact.name}
              </Text>
              {live ? <View style={styles.liveDot} /> : null}
            </View>
            <Text style={styles.headerSub} numberOfLines={1}>
              {contact.detail}
              {contact.phone ? ` · ${contact.phone}` : ''}
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={contact.phone ? `Call ${contact.name}` : 'Phone number unavailable'}
          onPress={() => void call()}
          style={({ pressed }) => [
            styles.callBtn,
            !contact.phone && styles.callBtnMuted,
            pressed && styles.pressed,
          ]}
        >
          <Icon
            name={icons.phone}
            size={18}
            color={contact.phone ? themePalette.accent : themePalette.muted}
          />
        </Pressable>
      </View>

      {order ? (
        <View style={styles.orderStrip}>
          <View style={styles.orderStripCopy}>
            <MonoText style={styles.orderStripTitle}>
              Order #{order.order_number} · {formatMoney(order.price_snapshot)}
            </MonoText>
            <Text style={styles.orderStripMeta} numberOfLines={1}>
              {order.material} · {order.quality} · ×{order.quantity} ·{' '}
              {formatPaymentMethod(order.payment_method)}
            </Text>
          </View>
          <Badge
            label={STATUS_LABELS[order.status] ?? order.status}
            tone={statusTone(order.status)}
          />
        </View>
      ) : null}

      {error ? (
        <View style={styles.errorWrap}>
          <Banner message={error} />
        </View>
      ) : null}

      {loading ? (
        <LoadingView label="Loading conversation…" />
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <OrderMessages
            orderId={orderId}
            viewerRole={viewerRole}
            otherPartyName={contact.name}
            priceSnapshot={order?.price_snapshot}
            onLiveChange={setLive}
          />
        </KeyboardAvoidingView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chatHeader: {
    minHeight: 62,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerIdentity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerAvatar: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: palette.soft,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatarText: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    lineHeight: 16,
    color: palette.ink,
  },
  headerCopy: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerName: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.text,
    flexShrink: 1,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.success,
  },
  headerSub: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  callBtn: {
    width: touchTarget - 4,
    height: touchTarget - 4,
    borderRadius: radius.pill,
    backgroundColor: palette.soft,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callBtnMuted: {
    backgroundColor: colors.surfaceSubtle,
    borderColor: colors.border,
    opacity: 0.65,
  },
  pressed: { opacity: 0.78 },

  orderStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: palette.soft,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  orderStripCopy: { flex: 1, gap: 2 },
  orderStripTitle: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    lineHeight: 16,
    color: palette.ink,
    ...tabularFigures,
  },
  orderStripMeta: {
    fontFamily: fonts.regular,
    fontSize: 11,
    lineHeight: 15,
    color: colors.muted,
  },
  errorWrap: { paddingHorizontal: 14, paddingTop: 10 },
});
