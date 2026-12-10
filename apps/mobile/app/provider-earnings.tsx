import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import {
  AppHeader,
  Badge,
  Caption,
  Card,
  Divider,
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
import {
  formatDate,
  formatMoney,
  formatPaymentMethod,
  STATUS_LABELS,
} from '../lib/format';
import { fonts } from '../lib/fonts';
import { summarizeProviderEarnings } from '../lib/provider-earnings';
import { colors, radius } from '../lib/theme';
import type { MarketplaceOrder } from '../lib/marketplace-types';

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

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const summary = useMemo(() => summarizeProviderEarnings(orders), [orders]);

  const openOrder = (order: MarketplaceOrder) => {
    router.push({
      pathname: '/provider-order/[id]' as never,
      params: {
        id: order.id,
        orderNumber: order.order_number,
        price: String(order.price_snapshot),
        material: order.material,
        quality: order.quality,
        quantity: String(order.quantity),
        status: order.status,
      },
    });
  };

  return (
    <ScreenScroll refreshing={refreshing} onRefresh={() => void load(true)}>
      <AppHeader back section="dashboard" />

      <View style={styles.intro}>
        <SpecLabel>PROVIDER FINANCES</SpecLabel>
        <PageTitle>Earnings</PageTitle>
        <MonoText style={styles.subtitle}>
          {formatMoney(summary.monthly)} this month · {formatMoney(summary.collected)} collected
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
              {summary.growthPct !== null ? (
                <Badge
                  label={`${summary.growthPct >= 0 ? '↗ +' : '↘ '}${summary.growthPct.toFixed(1)}%`}
                  tone={summary.growthPct >= 0 ? 'success' : 'warning'}
                />
              ) : null}
            </Row>
            <MonoText style={styles.revenueValue}>{formatMoney(summary.monthly)}</MonoText>
            <Caption>{summary.monthlyCount} billable orders this month</Caption>
            <View style={styles.chart}>
              {summary.chart.map((bar) => (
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
            <SpecLabel>ORDER REVENUE STATUS</SpecLabel>
            <EstimateRow label="Collected (completed)" value={formatMoney(summary.collected)} emphasis />
            <EstimateRow
              label="Awaiting pickup & handoff"
              value={formatMoney(summary.awaitingPickup)}
            />
            <EstimateRow label="In progress (estimated)" value={formatMoney(summary.inProgress)} />
            <Divider />
            <EstimateRow label="Completed jobs" value={String(summary.completedCount)} />
          </Card>

          <Card>
            <SpecLabel>DIRECT PAYMENTS COLLECTED</SpecLabel>
            <EstimateRow
              label={`Cash on pickup (${summary.byMethod.cashCount})`}
              value={formatMoney(summary.byMethod.cash)}
            />
            <EstimateRow
              label={`PromptPay (${summary.byMethod.promptPayCount})`}
              value={formatMoney(summary.byMethod.promptPay)}
            />
            <Caption>
              Customers pay you directly at handoff via cash or PromptPay. Forge does not hold
              funds, so no payout request is needed.
            </Caption>
          </Card>

          <Row style={styles.sectionHead}>
            <SectionTitle>Recent earnings</SectionTitle>
            <LinkText
              accessibilityLabel="Back to provider dashboard"
              onPress={() => router.replace('/provider' as never)}
            >
              Dashboard
            </LinkText>
          </Row>

          {summary.recentLedger.length === 0 ? (
            <EmptyView
              title="No earnings yet"
              message="Ready-for-pickup and completed orders will appear here with their payment method."
              action={<Icon name={icons.card} size={22} color={colors.muted} />}
            />
          ) : (
            summary.recentLedger.map((order) => {
              const isCollected = order.status === 'COMPLETED';
              return (
                <Card
                  key={order.id}
                  style={styles.entryRow}
                  onPress={() => openOrder(order)}
                  accessibilityLabel={`Order ${order.order_number}, ${formatPaymentMethod(order.payment_method)}, ${formatMoney(order.price_snapshot)}`}
                >
                  <View
                    style={[
                      styles.entryIcon,
                      isCollected ? styles.entryIconCollected : styles.entryIconPending,
                    ]}
                  >
                    <Icon
                      name={isCollected ? icons.check : icons.clock}
                      size={16}
                      color={isCollected ? colors.success : colors.muted}
                    />
                  </View>
                  <View style={styles.entryCopy}>
                    <MonoText style={styles.entryTitle}>Order #{order.order_number}</MonoText>
                    <Caption>
                      {formatPaymentMethod(order.payment_method)} ·{' '}
                      {STATUS_LABELS[order.status] ?? order.status}
                    </Caption>
                    <Caption>{formatDate(order.created_at)}</Caption>
                  </View>
                  <View style={styles.entryAmount}>
                    <MonoText style={styles.entryValue}>
                      {formatMoney(order.price_snapshot)}
                    </MonoText>
                    <Caption>{isCollected ? 'Collected' : 'At handoff'}</Caption>
                  </View>
                </Card>
              );
            })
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

  entryRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  entryIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryIconCollected: {
    backgroundColor: colors.successSurface,
  },
  entryIconPending: {
    backgroundColor: colors.surfaceSubtle,
  },
  entryCopy: { flex: 1, gap: 2 },
  entryTitle: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    lineHeight: 19,
    color: colors.text,
    ...tabularFigures,
  },
  entryAmount: {
    alignItems: 'flex-end',
    gap: 2,
  },
  entryValue: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    lineHeight: 19,
    color: colors.text,
    ...tabularFigures,
  },
});
