import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Linking, ScrollView, Text, View } from 'react-native';
import { StyleSheet } from '../../lib/themed-style-sheet';
import { ModelViewer } from '../../components/ModelViewer';
import {
  AppHeader,
  Banner,
  Button,
  Caption,
  Card,
  CardTitle,
  Chip,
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
  SectionTitle,
  SpecLabel,
  TimelineItem,
  tabularFigures,
} from '../../components/ui';
import { api, USE_MOCK_API } from '../../lib/api';
import { resolveFilamentModelColor } from '../../lib/filament-colors';
import { formatMoney, formatPaymentMethod, STATUS_LABELS } from '../../lib/format';
import { useMarketplaceOrder } from '../../lib/marketplace-hooks';
import type { ModelDetails } from '../../lib/marketplace-types';
import { resolveViewerSource } from '../../lib/model-preview';
import { fonts } from '../../lib/fonts';
import {
  nextProviderAction,
  ORDER_STAGES,
  progressForStatus,
} from '../../lib/order-status';
import { colors, radius } from '../../lib/theme';
import type { OrderStatus } from '../../lib/types';

const PROGRESS_PRESETS = [25, 50, 75, 95] as const;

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
    reload,
  } = useMarketplaceOrder(params.id);
  const [optimistic, setOptimistic] = useState<{
    baseUpdatedAt: string | undefined;
    status?: OrderStatus;
    progress?: number;
  } | null>(null);
  const [model, setModel] = useState<ModelDetails | null>(null);
  const [modelError, setModelError] = useState('');
  const [viewerInteracting, setViewerInteracting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [demoStarted, setDemoStarted] = useState(false);

  useEffect(() => {
    let active = true;
    const modelId = liveOrder?.modelId ?? liveOrder?.model_id;
    if (!modelId) return;
    api
      .getModel(modelId)
      .then((result) => {
        if (active) {
          setModel(result);
          setModelError('');
        }
      })
      .catch((err) => {
        if (active) {
          setModelError(err instanceof Error ? err.message : 'Could not load 3D model file.');
        }
      });
    return () => {
      active = false;
    };
  }, [liveOrder?.modelId, liveOrder?.model_id]);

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
        <ErrorView message={loadError} onRetry={() => void reload()} />
      </Screen>
    );
  }

  const orderNumber = liveOrder?.order_number ?? params.orderNumber ?? '—';
  const quote = Number(liveOrder?.price_snapshot ?? params.price ?? 0) || 0;
  const material = liveOrder?.material ?? params.material ?? 'PLA';
  const quality = liveOrder?.quality ?? params.quality ?? 'STANDARD';
  const quantity = liveOrder?.quantity ?? (Number(params.quantity) || 1);
  const pickupArea =
    liveOrder?.provider?.pickupAddress ??
    liveOrder?.provider?.pickupArea ??
    params.pickup ??
    'Pickup details in order';
  const title = model?.fileName ?? params.title ?? liveOrder?.printers?.name ?? 'Print job';

  const activeOptimistic =
    optimistic && optimistic.baseUpdatedAt === liveOrder?.updated_at ? optimistic : null;
  const status =
    activeOptimistic?.status ??
    liveOrder?.status ??
    ((params.status as OrderStatus) || 'CONFIRMED');
  const progress = activeOptimistic?.progress ?? liveOrder?.progress ?? fallbackProgress;
  const current = ORDER_STAGES.indexOf(status);
  const action = nextProviderAction(status);
  const showDemoPanel = __DEV__ || USE_MOCK_API;
  const demoAvailable = showDemoPanel && ['CONFIRMED', 'IN_QUEUE', 'PRINTING'].includes(status);
  const isTerminalCancelled = status === 'DECLINED' || status === 'CANCELLED';
  const visibleError = error || loadError;
  const preview = model ? resolveViewerSource(model) : null;

  const advance = async () => {
    if (!params.id || !action?.next) return;
    const nextStatus = action.next;
    if (['READY_FOR_PICKUP', 'COMPLETED'].includes(nextStatus)) {
      const confirmed = await new Promise<boolean>((resolve) => {
        Alert.alert(
          nextStatus === 'COMPLETED' ? 'Complete this order?' : 'Mark ready for pickup?',
          nextStatus === 'COMPLETED'
            ? 'The customer will see the order as completed. Only do this after handoff and direct payment are finished.'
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
      setOptimistic({
        baseUpdatedAt: liveOrder?.updated_at,
        status: nextStatus,
        progress: nextProgress,
      });
      void reload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update the order',
      );
    } finally {
      setBusy(false);
    }
  };

  const decline = async () => {
    if (!params.id || status !== 'PENDING_ACCEPTANCE') return;
    const confirmed = await new Promise<boolean>((resolve) => {
      Alert.alert(
        'Decline this request?',
        'The customer will be notified that you cannot fulfill this print.',
        [
          { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Decline', style: 'destructive', onPress: () => resolve(true) },
        ],
        { onDismiss: () => resolve(false) },
      );
    });
    if (!confirmed) return;
    setBusy(true);
    setError('');
    try {
      await api.updateMarketplaceStatus(params.id, 'DECLINED', 'Provider declined the order.');
      setOptimistic({
        baseUpdatedAt: liveOrder?.updated_at,
        status: 'DECLINED',
        progress: 0,
      });
      void reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not decline the order.');
    } finally {
      setBusy(false);
    }
  };

  const setProgressValue = async (target: number) => {
    if (!params.id || status !== 'PRINTING') return;
    const nextProgress = Math.max(0, Math.min(99, Math.round(target)));
    setBusy(true);
    setError('');
    setOptimistic({ baseUpdatedAt: liveOrder?.updated_at, progress: nextProgress });
    try {
      await api.updateMarketplaceProgress(params.id, nextProgress, status);
      void reload();
    } catch (err) {
      setOptimistic(null);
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
      void reload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not start the demo print.',
      );
    } finally {
      setBusy(false);
    }
  };

  const downloadModel = async () => {
    if (!model?.viewUrl) return;
    try {
      await Linking.openURL(model.viewUrl);
    } catch {
      Alert.alert('Download unavailable', 'Could not open the model file download link.');
    }
  };

  return (
    <Screen>
      <AppHeader back section="jobs" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!viewerInteracting}
      >
        <PageTitle>Job details</PageTitle>
        <MonoText style={styles.subtitle}>
          Order #{orderNumber} · {STATUS_LABELS[status] ?? status} · {progress}%
        </MonoText>

        {isTerminalCancelled ? (
          <Banner
            message={
              status === 'DECLINED'
                ? 'You declined this print request.'
                : 'This order was cancelled.'
            }
          />
        ) : null}

        {preview ? (
          <Card>
            <Row style={styles.between}>
              <SpecLabel>CUSTOMER 3D MODEL</SpecLabel>
              <MonoText style={styles.accentNumber}>
                {model ? `${model.volumeCm3.toFixed(2)} cm³` : ''}
              </MonoText>
            </Row>
            <View style={styles.viewer}>
              <ModelViewer
                url={preview.url}
                format={preview.format}
                progress={progress}
                buildVolume={liveOrder?.printers?.build_volume ?? undefined}
                color={resolveFilamentModelColor(liveOrder?.color)}
                onInteractionChange={setViewerInteracting}
              />
            </View>
            {model ? (
              <Caption>
                {model.fileName} · {model.boundingBox.x} × {model.boundingBox.y} ×{' '}
                {model.boundingBox.z} mm · {model.triangleCount.toLocaleString()} tris
                {model.isWatertight ? '' : ' · Non-watertight mesh'}
              </Caption>
            ) : null}
            {model?.viewUrl ? (
              <Button
                title="Download 3D file for slicing"
                size="sm"
                variant="secondary"
                onPress={() => void downloadModel()}
              />
            ) : null}
          </Card>
        ) : modelError ? (
          <Banner message={modelError} />
        ) : null}

        <Card>
          <Row style={styles.between}>
            <Text style={styles.summaryTitle} numberOfLines={2}>
              {title}
            </Text>
            <MonoText style={styles.accentMoney}>{formatMoney(quote)}</MonoText>
          </Row>
          <Caption>
            {material} · {quality} · Qty {quantity}
            {liveOrder?.color ? ` · ${liveOrder.color}` : ''}
          </Caption>
          <Divider />
          <EstimateRow label="Material" value={material} />
          <EstimateRow label="Quality" value={quality} />
          <EstimateRow label="Quantity" value={`×${quantity}`} />
          <EstimateRow label="Infill" value={`${liveOrder?.infill ?? 20}%`} />
          <EstimateRow
            label="Payment"
            value={formatPaymentMethod(liveOrder?.payment_method)}
          />
          <Divider />
          <EstimateRow label="ESTIMATED TOTAL" value={formatMoney(quote)} emphasis />
          <Caption>Pickup · {pickupArea}</Caption>
          <Caption>
            The customer sees this as an estimate until you confirm the final quote in messages.
          </Caption>
          <LinkText
            accessibilityLabel="Confirm quote with customer"
            onPress={() => router.push(`/messages/${params.id}?role=provider`)}
          >
            Confirm quote in messages
          </LinkText>
        </Card>

        <Card>
          <Row style={styles.between}>
            <SpecLabel>PRINT PROGRESS</SpecLabel>
            <MonoText style={styles.accentNumber}>{progress}%</MonoText>
          </Row>
          <ProgressBar value={progress} />
          {status === 'PRINTING' ? (
            <>
              <View style={styles.presetRow}>
                {PROGRESS_PRESETS.map((preset) => (
                  <Chip
                    key={preset}
                    label={`${preset}%`}
                    active={progress === preset}
                    onPress={() => void setProgressValue(preset)}
                  />
                ))}
              </View>
              <Row>
                <Button
                  title="−10%"
                  size="sm"
                  variant="secondary"
                  disabled={busy || progress <= 0}
                  onPress={() => void setProgressValue(progress - 10)}
                  style={styles.halfButton}
                />
                <Button
                  title="+10%"
                  size="sm"
                  variant="secondary"
                  disabled={busy || progress >= 99}
                  onPress={() => void setProgressValue(progress + 10)}
                  style={styles.halfButton}
                />
              </Row>
            </>
          ) : null}
        </Card>

        {showDemoPanel ? (
          <Panel>
            <CardTitle>Automated print demo (dev)</CardTitle>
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
        ) : null}

        {!isTerminalCancelled ? (
          <Card style={styles.timelineCard}>
            {ORDER_STAGES.map((stage, index) => {
              const state =
                current > index ? 'done' : current === index ? 'current' : 'upcoming';
              return (
                <TimelineItem
                  key={stage}
                  title={STATUS_LABELS[stage]}
                  detail={
                    state === 'done'
                      ? 'Completed'
                      : state === 'current'
                        ? 'In progress'
                        : 'Not started'
                  }
                  state={state}
                  last={index === ORDER_STAGES.length - 1}
                />
              );
            })}
          </Card>
        ) : null}

        {status === 'PICKED_UP' ? (
          <Banner
            tone="success"
            message="Customer confirmed pickup. Complete the order when the handoff is finished."
          />
        ) : null}
        {visibleError ? <Banner message={visibleError} /> : null}

        {!isTerminalCancelled ? (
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
        ) : null}

        {status === 'PENDING_ACCEPTANCE' ? (
          <Button
            title="Decline request"
            variant="danger"
            disabled={busy}
            onPress={() => void decline()}
          />
        ) : null}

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
          Status changes are shared with the customer.
        </Caption>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 96, gap: 14 },
  subtitle: { fontSize: 12, lineHeight: 17, color: colors.muted },
  between: { justifyContent: 'space-between' },
  viewer: {
    height: 260,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surfaceSubtle,
  },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
