import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import {
  AppHeader,
  Badge,
  Button,
  Caption,
  Card,
  EmptyView,
  ErrorView,
  EstimateRow,
  LinkText,
  LoadingView,
  MonoText,
  PageTitle,
  Row,
  ScreenScroll,
  SectionTitle,
  SpecLabel,
  tabularFigures,
} from '../components/ui';
import { Icon, icons } from '../components/icons';
import { api } from '../lib/api';
import { formatDate, formatMoney, STATUS_LABELS } from '../lib/format';
import { fonts } from '../lib/fonts';
import { colors, radius } from '../lib/theme';
import type { MarketplaceOrder } from '../lib/marketplace-types';

const CHART = [
  { month: 'JUN', height: 0.42 },
  { month: 'JUL', height: 0.55 },
  { month: 'AUG', height: 0.5 },
  { month: 'SEP', height: 0.72 },
  { month: 'OCT', height: 0.68 },
  { month: 'NOV', height: 1 },
];

export default function ProviderEarningsScreen() {
  const router = useRouter();
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      setOrders(await api.getMarketplaceProviderOrders());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load earnings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const summary = useMemo(() => {
    const now = new Date();
    const billable = orders.filter(
      (order) => order.status !== 'DECLINED' && order.status !== 'CANCELLED',
    );
    const thisMonth = billable.filter((order) => {
      const created = new Date(order.created_at);
      return created.getMonth() === now.getMonth() && created.getFullYear() === now.getFullYear();
    });
    const available = billable.filter((order) =>
      ['READY_FOR_PICKUP', 'PICKED_UP', 'COMPLETED'].includes(order.status),
    );
    const sum = (items: MarketplaceOrder[]) =>
      items.reduce((total, order) => total + Number(order.price_snapshot ?? 0), 0);
    return {
      monthly: sum(thisMonth),
      available: sum(available),
      count: thisMonth.length,
    };
  }, [orders]);

  const payouts = useMemo(
    () => orders.filter((order) =>
      ['READY_FOR_PICKUP', 'PICKED_UP', 'COMPLETED'].includes(order.status),
    ).slice(0, 6),
    [orders],
  );

  const requestPayout = () => {
    Alert.alert(
      'Request payout',
      `${formatMoney(summary.available)} will be queued for review. Payouts are simulated in this demo.`,
      [{ text: 'Done' }],
    );
  };

  return (
    <ScreenScroll
      refreshing={refreshing}
      onRefresh={() => void load(true)}
    >
      <AppHeader back section="dashboard" />

      <View style={styles.intro}>
        <SpecLabel>PROVIDER FINANCES</SpecLabel>
        <PageTitle>Earnings</PageTitle>
        <MonoText style={styles.subtitle}>
          {formatMoney(summary.monthly)} this month · {formatMoney(summary.available)} available payout
        </MonoText>
      </View>

      {error ? (
        <ErrorView title="Could not load earnings" message={error} onRetry={() => void load()} />
      ) : null}

      {loading ? (
        <LoadingView label="Loading earnings…" />
      ) : (
        <>
          <Card>
            <Row style={styles.between}>
              <SpecLabel>MONTHLY REVENUE</SpecLabel>
              <Badge label="↗ +18.4%" tone="success" />
            </Row>
            <MonoText style={styles.revenueValue}>{formatMoney(summary.monthly)}</MonoText>
            <Caption>{summary.count} billable orders this month</Caption>
            <View style={styles.chart}>
              {CHART.map((bar) => (
                <View key={bar.month} style={styles.chartColumn}>
                  <View style={styles.chartTrack}>
                    <View style={[styles.chartBar, { height: `${bar.height * 100}%` }]} />
                  </View>
                  <Caption style={styles.chartLabel}>{bar.month}</Caption>
                </View>
              ))}
            </View>
          </Card>

          <Card>
            <EstimateRow label="Available payout" value={formatMoney(summary.available)} />
            <EstimateRow label="Pending clearance" value={formatMoney(Math.max(0, summary.monthly - summary.available))} />
            <EstimateRow label="Completed jobs" value={String(orders.filter((order) => order.status === 'COMPLETED').length)} emphasis />
          </Card>

          <Button title="Request payout" onPress={requestPayout} disabled={summary.available <= 0} />

          <Row style={styles.sectionHead}>
            <SectionTitle>Recent payouts</SectionTitle>
            <LinkText
              accessibilityLabel="Back to provider dashboard"
              onPress={() => router.replace('/provider' as never)}
            >
              Dashboard
            </LinkText>
          </Row>

          {payouts.length === 0 ? (
            <EmptyView
              title="No payouts yet"
              message="Completed and ready-for-pickup orders will appear here."
              action={<Icon name={icons.card} size={22} color={colors.muted} />}
            />
          ) : (
            payouts.map((order) => (
              <Card key={order.id} style={styles.payoutRow}>
                <View style={styles.payoutIcon}>
                  <Icon name={icons.check} size={16} color={colors.success} />
                </View>
                <View style={styles.payoutCopy}>
                  <MonoText style={styles.payoutTitle}>Order #{order.order_number}</MonoText>
                  <Caption>
                    {STATUS_LABELS[order.status] ?? order.status} · {formatDate(order.created_at)}
                  </Caption>
                </View>
                <MonoText style={styles.payoutValue}>{formatMoney(order.price_snapshot)}</MonoText>
              </Card>
            ))
          )}
        </>
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  intro: { gap: 6 },
  subtitle: { fontSize: 11, lineHeight: 16, color: colors.muted },
  between: { justifyContent: 'space-between' },

  revenueValue: {
    fontFamily: fonts.monoBold,
    fontSize: 30,
    lineHeight: 36,
    color: colors.text,
    ...tabularFigures,
  },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 110, gap: 8, marginTop: 8 },
  chartColumn: { flex: 1, alignItems: 'center', gap: 6 },
  chartTrack: {
    width: '100%',
    height: 84,
    justifyContent: 'flex-end',
    borderRadius: radius.xs,
    backgroundColor: colors.surfaceSubtle,
  },
  chartBar: { width: '100%', borderRadius: radius.xs, backgroundColor: colors.accent },
  chartLabel: { fontSize: 9, lineHeight: 12 },

  sectionHead: { justifyContent: 'space-between' },

  payoutRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  payoutIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.successSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payoutCopy: { flex: 1, gap: 2 },
  payoutTitle: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    lineHeight: 19,
    color: colors.text,
    ...tabularFigures,
  },
  payoutValue: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    lineHeight: 19,
    color: colors.text,
    ...tabularFigures,
  },
});
