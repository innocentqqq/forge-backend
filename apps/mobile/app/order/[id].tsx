import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { StyleSheet } from '../../lib/themed-style-sheet';
import { ModelViewer } from '../../components/ModelViewer';
import { ProviderRatingCard } from '../../components/provider-rating-card';
import { AppHeader, Badge, Banner, Button, ErrorView, LoadingView, ProgressBar, Screen, SpecLabel, StatusPill, TimelineItem, tabularFigures } from '../../components/ui';
import { Icon, icons } from '../../components/icons';
import { api } from '../../lib/api';
import { resolveFilamentModelColor } from '../../lib/filament-colors';
import { resolveViewerSource } from '../../lib/model-preview';
import { useMarketplaceOrder } from '../../lib/marketplace-hooks';
import type { ModelDetails } from '../../lib/marketplace-types';
import { formatMoney, STATUS_LABELS } from '../../lib/format';
import { buildPromptPayPayload } from '../../lib/promptpay';
import { fonts } from '../../lib/fonts';
import { ORDER_STAGES, PRINT_COMPLETE_STATUSES } from '../../lib/order-status';
import { colors, radius, sectionPalettes } from '../../lib/theme';

const palette = sectionPalettes.orders;

function orderNumber(value: string) {
  if (!value) return 'FG-48291';
  return value.startsWith('FG-') ? value : `FG-${value}`;
}

function etaLabel(eta: string | null) {
  if (!eta) return 'Provider to confirm';
  const date = new Date(eta);
  if (Number.isNaN(date.getTime())) return 'Provider to confirm';
  const minutes = Math.max(0, Math.round((date.getTime() - Date.now()) / 60000));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.round(minutes / 60)} hr`;
}

export default function OrderTrackingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { order, loading, error, reload } = useMarketplaceOrder(id);
  const [model, setModel] = useState<ModelDetails | null>(null);
  const [modelError, setModelError] = useState('');
  const [viewerInteracting, setViewerInteracting] = useState(false);
  const [pickupBusy, setPickupBusy] = useState(false);
  const [pickupError, setPickupError] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState('');

  useEffect(() => {
    let active = true;
    if (!order?.modelId) return;
    api.getModel(order.modelId).then((result) => {
      if (active) setModel(result);
    }).catch((err) => {
      if (active) setModelError(err instanceof Error ? err.message : 'Could not load the model preview.');
    });
    return () => { active = false; };
  }, [order?.modelId]);

  if (loading && !order) {
    return <Screen><AppHeader back section="orders" /><LoadingView label="Loading order…" /></Screen>;
  }
  if (error && !order) {
    return <Screen><AppHeader back section="orders" /><ErrorView message={error} onRetry={() => void reload()} /></Screen>;
  }
  if (!order) return <Screen><AppHeader back section="orders" /><ErrorView message="Order not found." onRetry={() => router.replace('/orders')} /></Screen>;

  const currentIndex = ORDER_STAGES.indexOf(order.status);
  const isTerminated = order.status === 'DECLINED' || order.status === 'CANCELLED';
  const canCancel = ['PENDING_ACCEPTANCE', 'CONFIRMED', 'IN_QUEUE', 'PRINTING'].includes(
    order.status,
  );
  const canReview = order.status === 'PICKED_UP' || order.status === 'COMPLETED';
  const progress = PRINT_COMPLETE_STATUSES.includes(order.status)
    ? 100
    : Math.max(0, Math.min(100, order.progress));
  const preview = model ? resolveViewerSource(model) : null;
  const providerId =
    order.printers?.provider_id ?? order.provider?.id ?? order.printer_id;
  const providerName =
    order.printers?.name ?? order.provider?.displayName ?? 'your provider';
  const confirmPickup = async () => {
    setPickupBusy(true);
    setPickupError('');
    try {
      await api.updateMarketplaceStatus(
        order.id,
        'PICKED_UP',
        'Customer confirmed pickup.',
      );
      reload();
    } catch (err) {
      setPickupError(err instanceof Error ? err.message : 'Could not confirm pickup.');
    } finally {
      setPickupBusy(false);
    }
  };
  const cancelOrder = async () => {
    const confirmed = await new Promise<boolean>((resolve) => {
      Alert.alert(
        'Cancel this order?',
        'The provider will be notified and printing will be stopped if not already complete.',
        [
          { text: 'Keep order', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Cancel order', style: 'destructive', onPress: () => resolve(true) },
        ],
        { onDismiss: () => resolve(false) },
      );
    });
    if (!confirmed) return;
    setCancelBusy(true);
    setCancelError('');
    try {
      await api.updateMarketplaceStatus(order.id, 'CANCELLED', 'Customer cancelled the order.');
      reload();
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'Could not cancel this order.');
    } finally {
      setCancelBusy(false);
    }
  };
  const openDirections = () => {
    const hasCoords =
      order.provider?.type === 'LAB' &&
      typeof order.printers?.lat === 'number' &&
      typeof order.printers?.lng === 'number';
    const destination =
      order.provider?.pickupAddress ??
      (hasCoords ? `${order.printers?.lat},${order.printers?.lng}` : null) ??
      order.provider?.pickupArea ??
      order.printers?.name ??
      '3D printing provider';
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destination)}`;
    void Linking.openURL(url);
  };
  const promptPayPayload =
    order.payment_method === 'PROMPTPAY' && order.provider?.phone
      ? buildPromptPayPayload(order.provider.phone, Number(order.price_snapshot))
      : null;

  const sharePromptPay = () => {
    if (!promptPayPayload) return;
    void Share.share({
      title: `PromptPay for Order #${orderNumber(order.order_number)}`,
      message: `PromptPay transfer to ${order.provider?.displayName ?? 'Forge provider'} (${order.provider?.phone ?? ''}) — ${formatMoney(order.price_snapshot)}\nEMVCo QR payload:\n${promptPayPayload}`,
    });
  };

  const openMessages = () => {
    router.push(`/messages/${order.id}?role=customer`);
  };

  return (
    <Screen>
      <AppHeader back section="orders" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!viewerInteracting}
      >
        <View style={styles.statusRow}>
          <Badge
            label={
              isTerminated
                ? STATUS_LABELS[order.status] ?? order.status
                : `${Math.round(progress)}% complete`
            }
            tone={isTerminated ? 'danger' : 'success'}
          />
        </View>
        <View style={styles.intro}>
          <SpecLabel>STEP 05 · TRACK</SpecLabel>
          <Text style={styles.title}>Order #{orderNumber(order.order_number)}</Text>
          <Text style={styles.subtitle}>
            {isTerminated
              ? STATUS_LABELS[order.status] ?? order.status
              : `${STATUS_LABELS[order.status] ?? order.status} · ${Math.round(progress)}% · Expected ${etaLabel(order.eta)}`}
          </Text>
        </View>
        {isTerminated ? (
          <Banner
            message={
              order.status === 'DECLINED'
                ? 'The provider declined this request. You can upload or select another provider.'
                : 'This order was cancelled.'
            }
          />
        ) : null}
        <View style={styles.summary}>
          <Text style={styles.orderNumber}>Order #{orderNumber(order.order_number)}</Text>
          <Text style={styles.provider}>{order.printers?.name ?? 'Your provider'}</Text>
          <StatusPill
            label={STATUS_LABELS[order.status] ?? order.status}
            tone={
              isTerminated
                ? 'danger'
                : PRINT_COMPLETE_STATUSES.includes(order.status)
                  ? 'done'
                  : 'queued'
            }
          />
          <Text style={styles.meta}>{order.material} · {order.quality} · Qty {order.quantity}</Text>
          <Text style={styles.meta}>Estimate · {formatMoney(order.price_snapshot)}</Text>
          {error ? <Text accessibilityRole="alert" style={styles.pollError}>Could not refresh: {error}</Text> : null}
        </View>

        {preview ? (
          <View style={styles.viewer}>
            <ModelViewer
              url={preview.url}
              format={preview.format}
              progress={progress}
              buildVolume={order.printers?.build_volume ?? undefined}
              color={resolveFilamentModelColor(order.color)}
              onInteractionChange={setViewerInteracting}
            />
          </View>
        ) : null}
        {preview ? <Text style={styles.viewerHint}>Drag to rotate · two fingers to move or zoom</Text> : null}
        {modelError ? <Text accessibilityRole="alert" style={styles.pollError}>{modelError}</Text> : null}

        {!isTerminated ? (
          <View style={styles.timeline}>
            {ORDER_STAGES.map((stage, index) => {
              const done = currentIndex > index;
              const current = currentIndex === index;
              return (
                <TimelineItem
                  key={stage}
                  title={STATUS_LABELS[stage]}
                  detail={current ? 'Current status' : undefined}
                  state={done ? 'done' : current ? 'current' : 'upcoming'}
                  last={index === ORDER_STAGES.length - 1}
                />
              );
            })}
          </View>
        ) : null}

        {!isTerminated ? (
          <>
            <View style={styles.progressCard}>
              <View style={styles.progressRow}>
                <Text style={styles.progressLabel}>BUILD PROGRESS · {Math.round(progress)}%</Text>
                <Text style={styles.progressValue}>{progress}%</Text>
              </View>
              <ProgressBar value={progress} accent={palette.accent} />
            </View>

            <View style={styles.etaCard}>
              <View style={styles.etaThumb}><Text style={styles.etaValue}>{etaLabel(order.eta)}</Text></View>
              <Text style={styles.etaLabel}>Estimated ready time</Text>
            </View>
          </>
        ) : null}

        {!isTerminated && order.payment_method === 'PROMPTPAY' ? (
          <View style={styles.pickupCard}>
            <Text style={styles.pickupTitle}>PromptPay transfer</Text>
            <Text style={styles.pickupCopy}>
              {order.provider?.phone
                ? `Pay ${formatMoney(order.price_snapshot)} to ${order.provider.displayName} (${order.provider.phone}) at pickup.`
                : 'PromptPay recipient phone is shared once the provider accepts your order.'}
            </Text>
            {promptPayPayload ? (
              <Button
                title="Share PromptPay details"
                size="sm"
                variant="secondary"
                onPress={sharePromptPay}
              />
            ) : null}
          </View>
        ) : null}

        {order.status === 'READY_FOR_PICKUP' ? (
          <View style={styles.pickupCard}>
            <Text style={styles.pickupTitle}>Collect your print</Text>
            <Text style={styles.pickupCopy}>
              Confirm pickup once you have the model. The provider will then close the order.
            </Text>
            {pickupError ? <Text accessibilityRole="alert" style={styles.pollError}>{pickupError}</Text> : null}
            <Button
              title="I picked it up"
              loading={pickupBusy}
              onPress={() => void confirmPickup()}
            />
          </View>
        ) : null}
        {order.status === 'PICKED_UP' ? (
          <View style={styles.pickupCard}>
            <Text style={styles.pickupTitle}>Pickup confirmed</Text>
            <Text style={styles.pickupCopy}>Waiting for the provider to complete the order.</Text>
          </View>
        ) : null}
        {order.status === 'COMPLETED' ? (
          <View style={styles.pickupCard}>
            <Text style={styles.pickupTitle}>Order completed</Text>
            <Text style={styles.pickupCopy}>Thanks for printing with Forge.</Text>
          </View>
        ) : null}

        {providerId && canReview ? (
          <ProviderRatingCard
            providerId={providerId}
            orderId={order.id}
            providerName={providerName}
          />
        ) : null}

        {canCancel ? (
          <View style={styles.pickupCard}>
            {cancelError ? <Text accessibilityRole="alert" style={styles.pollError}>{cancelError}</Text> : null}
            <Button
              title="Cancel order"
              variant="danger"
              size="sm"
              loading={cancelBusy}
              onPress={() => void cancelOrder()}
            />
          </View>
        ) : null}

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Get directions to pickup"
            onPress={openDirections}
            style={styles.action}
          >
            <Icon name={icons.pin} size={20} color={colors.text} />
            <Text style={styles.actionLabel}>Directions</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Contact provider and open messages"
            onPress={openMessages}
            style={styles.action}
          >
            <Icon name={icons.chat} size={20} color={colors.text} />
            <Text style={styles.actionLabel}>Contact &amp; messages</Text>
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to my orders"
          onPress={() => router.push('/orders')}
          hitSlop={12}
        >
          <Text style={styles.link}>Back to my orders</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 96, gap: 14 },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  intro: { gap: 6 },
  title: { fontFamily: fonts.displayBold, fontSize: 27, lineHeight: 33, color: colors.text },
  subtitle: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 17, color: colors.muted },
  summary: {
    backgroundColor: palette.soft,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.md,
    padding: 14,
    gap: 8,
  },
  orderNumber: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 15, color: colors.muted, ...tabularFigures },
  provider: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.text },
  pollError: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.danger },
  viewer: {
    height: 340,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surfaceSubtle,
  },
  viewerHint: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.muted, textAlign: 'center', marginTop: -6 },
  timeline: { paddingHorizontal: 6, paddingVertical: 4 },
  step: { flexDirection: 'row', gap: 14 },
  rail: { width: 24, alignItems: 'center' },
  dot: { width: 23, height: 23, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  line: { width: 2, flex: 1, minHeight: 20, marginVertical: 2, backgroundColor: colors.border },
  lineDone: { backgroundColor: colors.success },
  stepCopy: { flex: 1, paddingBottom: 18 },
  stepTitle: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted },
  stepTitleActive: { fontFamily: fonts.semibold, color: colors.text },
  stepDetail: { marginTop: 3, fontFamily: fonts.regular, fontSize: 12, lineHeight: 16.8, color: colors.link },
  progressCard: { backgroundColor: colors.accentSoft, borderRadius: radius.md, padding: 18, gap: 14 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between' },
  progressLabel: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 17, letterSpacing: 0.5, color: colors.muted },
  progressValue: { fontFamily: fonts.monoBold, fontSize: 15, lineHeight: 20, color: colors.text, ...tabularFigures },
  etaCard: { backgroundColor: colors.accentSoft, borderRadius: radius.md, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 },
  etaThumb: { minWidth: 88, minHeight: 62, paddingHorizontal: 8, paddingVertical: 8, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  etaValue: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.text, textAlign: 'center', ...tabularFigures },
  etaLabel: { flex: 1, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.text },
  pickupCard: { backgroundColor: colors.surface, borderRadius: radius.md, padding: 14, gap: 8 },
  pickupTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.text },
  pickupCopy: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18.2, color: colors.muted },
  actions: { flexDirection: 'row', gap: 12 },
  action: { flex: 1, minHeight: 66, borderRadius: radius.md, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', gap: 5, padding: 8 },
  actionLabel: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18.2, color: colors.text, textAlign: 'center' },
  link: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18.2, color: colors.link, textAlign: 'center' },
});
