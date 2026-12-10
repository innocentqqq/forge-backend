import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import {
  AppHeader,
  Badge,
  Button,
  Card,
  CardTitle,
  EmptyView,
  ErrorView,
  ForgeAvatar,
  LoadingView,
  MonoText,
  Screen,
  SettingRow,
  SpecLabel,
} from '../components/ui';
import { icons } from '../components/icons';
import { accountDisplayName } from '../lib/account';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatMoney } from '../lib/format';
import type { ProviderProfile } from '../lib/provider-onboarding';
import { colors, layout } from '../lib/theme';
import type { MarketplaceOrder } from '../lib/marketplace-types';

export default function ProviderProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [provider, setProvider] = useState<ProviderProfile | null>(null);
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let nextProvider: ProviderProfile | null = null;
      try {
        nextProvider = await api.getMyProvider();
      } catch (err) {
        if (!(err instanceof ApiError && err.code === 'PROVIDER_NOT_FOUND')) throw err;
      }
      setProvider(nextProvider);
      setOrders(nextProvider ? await api.getMarketplaceProviderOrders() : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your provider profile');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading) {
    return (
      <Screen>
        <AppHeader back section="shop" />
        <LoadingView label="Loading provider profile…" />
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen>
        <AppHeader back section="shop" />
        <ErrorView message={error} onRetry={() => void load()} />
      </Screen>
    );
  }

  if (!provider) {
    return (
      <Screen>
        <AppHeader back section="shop" />
        <EmptyView
          title="No provider profile"
          message="Register as a provider to see your shop profile."
          action={<Button title="Become a provider" onPress={() => router.push('/provider-onboarding' as never)} />}
        />
      </Screen>
    );
  }

  const activePrinters = provider.printers.filter((printer) => printer.isActive).length;
  const completed = orders.filter(
    (order) => order.status === 'PICKED_UP' || order.status === 'COMPLETED',
  ).length;
  const revenue = orders
    .filter((order) => order.status !== 'DECLINED' && order.status !== 'CANCELLED')
    .reduce((total, order) => total + Number(order.price_snapshot ?? 0), 0);
  const accountName = accountDisplayName(user, provider.displayName);
  const initials = accountName
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <Screen>
      <AppHeader back section="shop" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card style={styles.identity}>
          <ForgeAvatar initials={initials} />
          <View style={styles.identityCopy}>
            <CardTitle>{accountName}</CardTitle>
            <MonoText style={styles.subtitle}>
              {provider.displayName} · {provider.verification.isVerified ? 'Verified' : 'Unverified'} ·{' '}
              {provider.pickupArea} · {activePrinters} printers
            </MonoText>
          </View>
        </Card>

        <View style={styles.statsRow}>
          <Card style={styles.stat}>
            <MonoText style={styles.statValue}>{completed}</MonoText>
            <SpecLabel>COMPLETED</SpecLabel>
          </Card>
          <Card style={styles.stat}>
            <MonoText style={styles.statValue}>{activePrinters}</MonoText>
            <SpecLabel>PRINTERS</SpecLabel>
          </Card>
          <Card style={styles.stat}>
            <MonoText style={styles.statValue}>{formatMoney(revenue)}</MonoText>
            <SpecLabel>REVENUE</SpecLabel>
          </Card>
        </View>

        <Card>
          <View style={styles.sectionHead}>
            <SpecLabel>SHOP DETAILS</SpecLabel>
            <Badge label={provider.status === 'active' ? 'LIVE' : provider.status.toUpperCase()} tone="success" />
          </View>
          <SettingRow
            icon={icons.settings}
            title="Shop name & contact"
            detail={provider.contactPhone ?? 'No phone number added'}
            accent={colors.accent}
            onPress={() => router.push('/provider-shop/profile' as never)}
          />
          <SettingRow
            icon={icons.locate}
            title="Pickup area"
            detail={provider.pickupArea}
            accent={colors.accent}
            onPress={() => router.push('/provider-shop/location' as never)}
          />
          <SettingRow
            icon={icons.printer}
            title="Printer management"
            detail={`${activePrinters} active · ${provider.printers.length} total`}
            accent={colors.accent}
            onPress={() => router.push('/provider-shop/printers' as never)}
          />
        </Card>

        <Card>
          <SpecLabel>WORKSPACE</SpecLabel>
          <SettingRow
            icon={icons.briefcase}
            title="Earnings"
            detail="Revenue, payment methods, and recent jobs"
            accent={colors.accent}
            onPress={() => router.push('/provider-earnings' as never)}
          />
          <SettingRow
            icon={icons.swap}
            title="Switch to Customer Mode"
            detail="Discover and order prints"
            accent={colors.accent}
            onPress={() => router.replace('/(tabs)' as never)}
          />
        </Card>

        <Button
          title="Open full provider setup"
          variant="ghost"
          size="sm"
          style={styles.setupButton}
          onPress={() => router.push('/provider-onboarding' as never)}
        />
        <View style={{ height: 24 }} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.gutter, paddingTop: 16, paddingBottom: 96, gap: 14 },
  identity: { flexDirection: 'row', alignItems: 'center' },
  identityCopy: { flex: 1, gap: 4 },
  subtitle: { fontSize: 11, lineHeight: 16 },

  statsRow: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, gap: 4 },
  statValue: { fontSize: 18, lineHeight: 23 },

  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  setupButton: { width: '100%' },
});
