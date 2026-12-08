import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Platform, ScrollView, View } from 'react-native';
import { StyleSheet } from '../../lib/themed-style-sheet';
import { OrderMessages } from '../../components/order-messages';
import {
  AppHeader,
  Banner,
  Button,
  Card,
  CardTitle,
  Caption,
  LoadingView,
  Screen,
  SectionHero,
} from '../../components/ui';
import { api } from '../../lib/api';
import type { MarketplaceOrder } from '../../lib/marketplace-types';
import type { OrderMessageRole } from '../../lib/types';
import { colors, layout } from '../../lib/theme';

function telUri(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

export default function OrderMessagesScreen() {
  const { orderId, role } = useLocalSearchParams<{ orderId: string; role?: string }>();
  const viewerRole: OrderMessageRole = role === 'provider' ? 'PROVIDER' : 'CUSTOMER';
  const [order, setOrder] = useState<MarketplaceOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  const call = async () => {
    if (!contact.phone) return;
    try {
      await Linking.openURL(telUri(contact.phone));
    } catch {
      Alert.alert('Cannot call', `Your device could not open ${contact.phone}.`);
    }
  };

  if (loading) {
    return (
      <Screen>
        <AppHeader back section="messages" />
        <ScrollView contentContainerStyle={styles.content}>
          <LoadingView label="Loading conversation…" />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <AppHeader back section="messages" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <SectionHero
            section="messages"
            title="Messages"
            subtitle={`Order ${order?.order_number ?? orderId}`}
          />

          {error ? <Banner message={error} /> : null}

          <Card style={styles.contactCard}>
            <View style={styles.contactCopy}>
              <Caption>{contact.detail}</Caption>
              <CardTitle>{contact.name}</CardTitle>
              <Caption style={styles.contactPhone}>
                {contact.phone ?? 'No phone number added yet'}
              </Caption>
            </View>
            <Button
              title="Call"
              variant="secondary"
              size="sm"
              disabled={!contact.phone}
              onPress={() => void call()}
            />
          </Card>

          <OrderMessages orderId={orderId} viewerRole={viewerRole} />
          <Caption>
            Messages are stored with this order so both sides can refer back to pickup details.
          </Caption>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: layout.gutter, paddingTop: 16, paddingBottom: 96, gap: 14 },
  contactCard: { flexDirection: 'row', alignItems: 'center' },
  contactCopy: { flex: 1, gap: 2 },
  contactPhone: { color: colors.link, fontSize: 13, lineHeight: 18 },
});
