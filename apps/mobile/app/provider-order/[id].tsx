import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Text } from 'react-native';
import { StyleSheet } from '../../lib/themed-style-sheet';
import {
  AppHeader,
  Banner,
  Button,
  Caption,
  Card,
  CardTitle,
  Divider,
  ErrorView,
  EstimateRow,
  LinkText,
  LoadingView,
  MonoText,
  PageTitle,
  Panel,
  ProgressBar,
  Row,
  Screen,
  ScreenScroll,
  SectionTitle,
  SpecLabel,
  TimelineItem,
  tabularFigures,
} from '../../components/ui';
import { api } from '../../lib/api';
import { formatMoney, STATUS_LABELS } from '../../lib/format';
import { useMarketplaceOrder } from '../../lib/marketplace-hooks';
import { fonts } from '../../lib/fonts';
import {
  nextProviderAction,
  ORDER_STAGES,
  progressForStatus,
} from '../../lib/order-status';
import { colors } from '../../lib/theme';
import type { OrderStatus } from '../../lib/types';

export default function ProviderOrderScreen() {
  const params = useLocalSearchParams<{
    id?: string;
    orderNumber?: string;
    title?: string;
    price?: string;
    material?: string;
    quality?: string;
    quantity?: string;
    status?: string;
    pickup?: string;
    progress?: string;
  }>();
  const router = useRouter();
  const fallbackProgress = Number.isFinite(Number(params.progress))
    ? Number(params.progress)
    : 0;
  const {
    order: liveOrder,
    loading,
    error: loadError,
  } = useMarketplaceOrder(params.id);
  const [manualStatus, setManualStatus] = useState<OrderStatus>(
    (params.status as OrderStatus) || 'CONFIRMED',
  );
  const [manualProgress, setManualProgress] = useState(fallbackProgress);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [demoStarted, setDemoStarted] = useState(false);

  const quote = Number(liveOrder?.price_snapshot ?? params.price ?? 0) || 0;
  const materialCost = Math.round(quote * 0.33);
  const machineCost = Math.round(quote * 0.24);
  const labourCost = Math.round(quote * 0.17);
  const serviceCost = Math.max(0, quote - materialCost - machineCost - labourCost);

  if (!params.id) {
    return (
      <Screen>
        <AppHeader back section="jobs" />
        <ErrorView
          title="Order unavailable"
          message="This order link is missing its ID."
        />
      </Screen>
    );
  }
  if (loading && !liveOrder) {
    return (
      <Screen>
        <AppHeader back section="jobs" />
        <LoadingView label="Loading order…" />
      </Screen>
    );
  }
  if (loadError && !liveOrder) {
    return (
      <Screen>
        <AppHeader back section="jobs" />
        <ErrorView message={loadError} />
      </Screen>
    );
  }

  const status = liveOrder?.status ?? manualStatus;
  const progress = liveOrder?.progress ?? manualProgress;
  const current = ORDER_STAGES.indexOf(status);
  const action = nextProviderAction(status);
  const demoAvailable = ['CONFIRMED', 'IN_QUEUE', 'PRINTING'].includes(status);
  const visibleError = error || loadError;

  const advance = async () => {
    if (!params.id || !action?.next) return;
    const nextStatus = action.next;
    if (['READY_FOR_PICKUP', 'COMPLETED'].includes(nextStatus)) {
      const confirmed = await new Promise<boolean>((resolve) => {
        Alert.alert(
          nextStatus === 'COMPLETED' ? 'Complete this order?' : 'Mark ready for pickup?',
          nextStatus === 'COMPLETED'
            ? 'The customer will see the order as completed. Only do this after the handoff is finished.'
            : 'The customer will be told their print is ready for pickup.',
          [
            { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Confirm', onPress: () => resolve(true) },
          ],
          { onDismiss: () => resolve(false) },
        );
      });
      if (!confirmed) return;
    }
    setBusy(true);
    setError('');
    try {
      const nextProgress = progressForStatus(nextStatus, progress);
      await api.updateMarketplaceProgress(params.id, nextProgress, nextStatus);
      setManualStatus(nextStatus);
      setManualProgress(nextProgress);
      router.back();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update the order',
      );
    } finally {
      setBusy(false);
    }
  };

  const adjustProgress = async (amount: number) => {
    if (!params.id || status !== 'PRINTING') return;
    const nextProgress = Math.max(0, Math.min(99, progress + amount));
    setBusy(true);
    setError('');
    try {
      await api.updateMarketplaceProgress(params.id, nextProgress, status);
      setManualProgress(nextProgress);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update progress.',
      );
    } finally {
      setBusy(false);
    }
  };

  const startDemo = async () => {
    if (!params.id) return;
    setBusy(true);
    setError('');
    try {
      await api.startDemoPrint(params.id);
      setDemoStarted(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not start the demo print.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenScroll>
      <AppHeader back section="jobs" />

      <PageTitle>Active jobs</PageTitle>
      <MonoText style={styles.subtitle}>
        Order #{params.orderNumber ?? '—'} · {STATUS_LABELS[status] ?? status} · {progress}%
      </MonoText>

      <Card>
        <Row style={styles.between}>
          <Text style={styles.summaryTitle} numberOfLines={2}>
            {params.title ?? 'Print job'}
          </Text>
          <MonoText style={styles.accentMoney}>
            {formatMoney(Number(params.price) || 0)}
          </MonoText>
        </Row>
        <Caption>
          {params.material ?? 'PLA'} · {params.quality ?? '0.15 mm'} · Qty{' '}
          {params.quantity ?? '1'}
        </Caption>
        <Divider />
        <EstimateRow label="Material" value={formatMoney(materialCost)} />
        <EstimateRow label="Machine time" value={formatMoney(machineCost)} />
        <EstimateRow label="Labour" value={formatMoney(labourCost)} />
        <EstimateRow label="Service & margin" value={formatMoney(serviceCost)} />
        <Divider />
        <EstimateRow label="FINAL QUOTATION" value={formatMoney(quote)} emphasis />
        <Caption>Pickup · {params.pickup ?? 'Pickup details in order'}</Caption>
        <Caption>
          The customer sees this as an estimate until you confirm it in messages.
        </Caption>
        <LinkText
          accessibilityLabel="Send quotation to customer"
          onPress={() => router.push(`/messages/${params.id}?role=provider`)}
        >
          Send quotation
        </LinkText>
      </Card>

      <Card>
        <Row style={styles.between}>
          <SpecLabel>PRINT PROGRESS</SpecLabel>
          <MonoText style={styles.accentNumber}>{progress}%</MonoText>
        </Row>
        <ProgressBar value={progress} />
        {status === 'PRINTING' ? (
          <Row>
            <Button
              title="−10%"
              size="sm"
              variant="secondary"
              disabled={busy || progress <= 0}
              onPress={() => void adjustProgress(-10)}
              style={styles.halfButton}
            />
            <Button
              title="+10%"
              size="sm"
              variant="secondary"
              disabled={busy || progress >= 99}
              onPress={() => void adjustProgress(10)}
              style={styles.halfButton}
            />
          </Row>
        ) : null}
      </Card>

      <Panel>
        <CardTitle>Automated print demo</CardTitle>
        <Caption>
          {status === 'PICKED_UP'
            ? 'The customer confirmed pickup. Complete the order to finish the handoff.'
            : status === 'COMPLETED'
              ? 'This order is complete.'
              : demoStarted
                ? `Print running at ${progress}%. The customer tracking screen updates as it builds.`
                : 'Accepts the order and reveals the model from 0% to 100% over 60 seconds.'}
        </Caption>
        {demoAvailable ? (
          <Button
            title={demoStarted ? 'Demo running…' : 'Start Demo Print (60s)'}
            accessibilityLabel="Start 60-second demo print"
            size="sm"
            variant={demoStarted ? 'secondary' : 'ghost'}
            loading={busy && !demoStarted}
            disabled={busy || demoStarted}
            onPress={() => void startDemo()}
          />
        ) : null}
        {params.id ? (
          <LinkText
            accessibilityLabel="Open customer tracking"
            onPress={() => router.push(`/order/${params.id}`)}
          >
            Open customer tracking
          </LinkText>
        ) : null}
      </Panel>

      <Card style={styles.timelineCard}>
        {ORDER_STAGES.map((stage, index) => {
          const state =
            current > index ? 'done' : current === index ? 'current' : 'upcoming';
          return (
            <TimelineItem
              key={stage}
              title={STATUS_LABELS[stage]}
              detail={state === 'done' ? 'Completed' : state === 'current' ? 'In progress' : 'Not started'}
              state={state}
              last={index === ORDER_STAGES.length - 1}
            />
          );
        })}
      </Card>

      {status === 'PICKED_UP' ? (
        <Banner
          tone="success"
          message="Customer confirmed pickup. Complete the order when the handoff is finished."
        />
      ) : null}
      {visibleError ? <Banner message={visibleError} /> : null}

      <Button
        title={
          action?.label === 'Mark ready for pickup'
            ? 'Mark Ready for Pickup'
            : action?.label ??
              (status === 'COMPLETED' ? 'Order completed' : 'No action available')
        }
        accessibilityLabel={
          action?.label ??
          (status === 'COMPLETED' ? 'Order completed' : 'No action available')
        }
        onPress={() => void advance()}
        loading={busy}
        disabled={!action?.next}
      />

      <Card>
        <SectionTitle>Customer contact</SectionTitle>
        <Caption>{liveOrder?.customer?.fullName ?? 'Customer'}</Caption>
        <MonoText style={styles.accentNumber}>
          {liveOrder?.customer?.phone ?? 'No phone number added yet'}
        </MonoText>
      </Card>

      <LinkText
        accessibilityLabel="Contact customer and open messages"
        onPress={() => router.push(`/messages/${params.id}?role=provider`)}
      >
        Send customer update
      </LinkText>
      <Caption style={styles.footnote}>
        Status changes are shared with the customer in real time.
      </Caption>
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  subtitle: { fontSize: 12, lineHeight: 17, color: colors.muted },
  between: { justifyContent: 'space-between' },
  summaryTitle: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.text,
  },
  accentMoney: {
    fontFamily: fonts.monoBold,
    fontSize: 16,
    lineHeight: 20,
    color: colors.accent,
    ...tabularFigures,
  },
  accentNumber: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.accent,
    ...tabularFigures,
  },
  halfButton: { flex: 1 },
  timelineCard: { gap: 0 },
  footnote: { textAlign: 'center' },
});
