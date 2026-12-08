import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from '../lib/themed-style-sheet';
import { AppHeader, Banner, Button, Screen, SpecLabel, tabularFigures } from '../components/ui';
import { Icon, icons } from '../components/icons';
import { ModelViewer } from '../components/ModelViewer';
import { api, USE_MOCK_API } from '../lib/api';
import { resolveViewerSource } from '../lib/model-preview';
import { formatDistanceAway, formatMoney } from '../lib/format';
import { fonts } from '../lib/fonts';
import { colors, radius, sectionPalettes } from '../lib/theme';
import { useTheme } from '../lib/theme-context';
import type { ModelDetails } from '../lib/marketplace-types';
import { MATERIALS, QUALITIES, type Material, type PaymentMethod, type Quality } from '../lib/types';

const palette = sectionPalettes.configure;

const COLORS = [
  { name: 'White', hex: '#FFFFFF', border: '#0066FF' },
  { name: 'Black', hex: '#000000', border: '#000000' },
  { name: 'Blue', hex: '#5261FF', border: '#5261FF' },
  { name: 'Red', hex: '#FF0000', border: '#FF0000' },
  { name: 'Green', hex: '#00CE1F', border: '#00CE1F' },
  { name: 'Orange', hex: '#FF7700', border: '#FF7700' },
];

const QUALITY_COPY: Record<Quality, { title: string; layers: string }> = {
  DRAFT: { title: 'Draft', layers: '0.2mm Layers' },
  STANDARD: { title: 'Standard', layers: '0.15mm Layers' },
  HIGH: { title: 'High', layers: '0.1mm Layers' },
};

// The documented formula: rate × volume × quantity × quality factor.
const QUALITY_FACTORS: Record<Quality, number> = {
  DRAFT: 0.8,
  STANDARD: 1,
  HIGH: 1.3,
};

const RATE_PER_CM3: Record<Material, number> = {
  PLA: 0.05,
  ABS: 0.07,
  PETG: 0.08,
  TPU: 0.12,
};

const MATERIAL_RATES: Record<Material, string> = {
  PLA: '฿0.05/cm³',
  ABS: '฿0.07/cm³',
  PETG: '฿0.08/cm³',
  TPU: '฿0.12/cm³',
};

/** Route params arrive as strings (or arrays on web); keep parsing in one place. */
function numericParam(value: unknown, fallback: number): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string' || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function stringParam(value: unknown): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === 'string' ? raw : '';
}

export default function PrintSettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { mode } = useTheme();
  const params = useLocalSearchParams<{
    modelId?: string;
    fileName?: string;
    providerId?: string;
    providerName?: string;
    providerEstimate?: string;
    distanceKm?: string;
    priceFactor?: string;
    pricePerCm3?: string;
    minimumOrder?: string;
    buildX?: string;
    buildY?: string;
    buildZ?: string;
    materials?: string;
  }>();
  const [material, setMaterial] = useState<Material>('PLA');
  const [quality, setQuality] = useState<Quality>('STANDARD');
  const [color, setColor] = useState('White');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH_ON_PICKUP');
  const [quantity, setQuantity] = useState(1);
  const [model, setModel] = useState<ModelDetails | null>(null);
  const [modelError, setModelError] = useState('');
  const [estimate, setEstimate] = useState<number | null>(null);
  const [loadingEstimate, setLoadingEstimate] = useState(true);
  const [estimateError, setEstimateError] = useState('');
  const [viewerInteracting, setViewerInteracting] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState('');

  const directOrder = Boolean(stringParam(params.providerId));
  const loadingModel = Boolean(params.modelId) && !model && !modelError;
  const preview = model ? resolveViewerSource(model) : null;

  useEffect(() => {
    let active = true;
    api
      .getProfile()
      .then((profile) => {
        if (!active) return;
        if (MATERIALS.includes(profile.preferences.material)) {
          setMaterial(profile.preferences.material);
        }
        if (QUALITIES.includes(profile.preferences.quality)) {
          setQuality(profile.preferences.quality);
        }
        if (profile.preferences.color && COLORS.some((c) => c.name === profile.preferences.color)) {
          setColor(profile.preferences.color);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!params.modelId) return;
    api.getModel(params.modelId).then((result) => {
      if (active) setModel(result);
    }).catch((err) => {
      if (active) setModelError(err instanceof Error ? err.message : 'Could not load model details.');
    });
    return () => { active = false; };
  }, [params.modelId]);

  useEffect(() => {
    if (!model || directOrder) return;
    let active = true;
    const timer = setTimeout(() => {
      setLoadingEstimate(true);
      setEstimateError('');
      api.estimate({
        modelId: model.id,
        material,
        quality,
        quantity,
      }).then((result) => {
        if (active) setEstimate(result.estimate);
      }).catch((err) => {
        if (active) setEstimateError(err instanceof Error ? err.message : 'Could not calculate estimate.');
      }).finally(() => {
        if (active) setLoadingEstimate(false);
      });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [model, material, quality, quantity, directOrder]);

  const distanceKm = numericParam(params.distanceKm, Number.NaN);
  const priceFactor = Math.max(0.01, numericParam(params.priceFactor, 1));
  const printerRate = Math.max(0, numericParam(params.pricePerCm3, 0));
  const minimumOrder = Math.max(0, numericParam(params.minimumOrder, 0));
  const providerEstimate = Math.max(0, numericParam(params.providerEstimate, 0));
  const buildVolume = {
    x: numericParam(params.buildX, 0),
    y: numericParam(params.buildY, 0),
    z: numericParam(params.buildZ, 0),
  };
  const hasBuildVolume = buildVolume.x > 0 && buildVolume.y > 0 && buildVolume.z > 0;
  const supportedMaterialsKey = stringParam(params.materials).trim();

  const materialRate = printerRate > 0 ? printerRate : RATE_PER_CM3[material];
  const printCost = useMemo(() => {
    if (!model) return null;
    const base =
      materialRate *
      model.volumeCm3 *
      quantity *
      QUALITY_FACTORS[quality] *
      priceFactor;
    return Number(base.toFixed(2));
  }, [model, materialRate, quantity, quality, priceFactor]);

  const finalPrice = useMemo(() => {
    if (!model) return null;
    // The provider profile already carries a price calculated from its rates
    // and the pickup distance. Keep it as the base and scale it by the current
    // quantity/quality instead of losing it to a second provider lookup.
    if (providerEstimate > 0) {
      const scaled =
        providerEstimate *
        quantity *
        (QUALITY_FACTORS[quality] / QUALITY_FACTORS.STANDARD);
      return Number(scaled.toFixed(2));
    }
    if (printCost === null) return null;
    return Number(Math.max(printCost, minimumOrder).toFixed(2));
  }, [model, providerEstimate, quantity, quality, printCost, minimumOrder]);

  const providerIssue = useMemo(() => {
    if (!directOrder || !model) return '';
    const allowedMaterials = supportedMaterialsKey
      .split(',')
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean);
    if (
      allowedMaterials.length > 0 &&
      !allowedMaterials.includes(material)
    ) {
      return `${stringParam(params.providerName) || 'This provider'} does not list ${material} for this printer.`;
    }
    if (
      hasBuildVolume &&
      (model.boundingBox.x > buildVolume.x ||
        model.boundingBox.y > buildVolume.y ||
        model.boundingBox.z > buildVolume.z)
    ) {
      return 'This model is larger than the provider’s build volume.';
    }
    return '';
  }, [
    directOrder,
    model,
    supportedMaterialsKey,
    material,
    hasBuildVolume,
    buildVolume.x,
    buildVolume.y,
    buildVolume.z,
    params.providerName,
  ]);

  const placeWithProvider = async () => {
    if (!params.modelId || !params.providerId || finalPrice === null || providerIssue) return;
    setPlacing(true);
    setPlaceError('');
    try {
      const order = await api.createMarketplaceOrder({
        modelId: params.modelId,
        providerId: params.providerId,
        material,
        quality,
        quantity,
        color,
        paymentMethod,
      });
      if (USE_MOCK_API) {
        router.replace(`/order/${order.id}`);
      } else {
        router.replace({
          pathname: '/order-confirmation',
          params: {
            orderId: order.id,
            orderNumber: order.order_number,
            printer: stringParam(params.providerName) || 'Your provider',
            eta: order.eta ?? '',
            status: order.status ?? '',
            price: String(finalPrice),
          },
        });
      }
    } catch (err) {
      setPlaceError(err instanceof Error ? err.message : 'Could not place the order.');
    } finally {
      setPlacing(false);
    }
  };

  const findProviders = () =>
    router.push({
      pathname: '/printers' as never,
      params: {
        modelId: params.modelId ?? '',
        fileName: params.fileName ?? '',
        material,
        quality,
        color,
        quantity: String(quantity),
        paymentMethod,
        infill: '20',
      },
    });

  const buttonTitle = directOrder
    ? placing
      ? 'Placing order…'
      : finalPrice === null
        ? 'Calculating price…'
        : `Place order · ${formatMoney(finalPrice)}`
    : 'Find Nearby Printers';

  return (
    <Screen>
      <AppHeader back section="configure" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!viewerInteracting}
      >
        <View style={styles.intro}>
          <SpecLabel>STEP 02 · CONFIGURE</SpecLabel>
          <Text style={styles.title}>Configure print</Text>
          <Text style={styles.subtitle}>
            {material} · {color} · {QUALITY_COPY[quality].title} · ×{quantity}
          </Text>
        </View>

        {preview ? (
          <View style={styles.viewer}>
            <ModelViewer
              url={preview.url}
              format={preview.format}
              buildVolume={hasBuildVolume ? buildVolume : undefined}
              onInteractionChange={setViewerInteracting}
            />
          </View>
        ) : null}
        {model && !model.isWatertight ? (
          <Banner message="This mesh is not watertight (open edges detected). Volume estimates may be approximate and the provider may ask for a repaired file." />
        ) : null}
        {loadingModel ? <Text style={styles.info}>Loading model details…</Text> : null}
        {!params.modelId ? <Text accessibilityRole="alert" style={styles.error}>Upload a model before configuring a print.</Text> : null}
        {modelError ? <Text accessibilityRole="alert" style={styles.error}>{modelError}</Text> : null}

        <View style={styles.objectCard}>
          <View style={styles.objectThumb}>
            <Icon name={icons.box} size={48} color={colors.text} />
          </View>
          <View style={styles.objectCopy}>
            <Text
              style={styles.objectName}
              numberOfLines={2}
              accessibilityLabel={params.fileName ?? 'Example Object'}
            >
              {params.fileName ?? 'Example Object'}
            </Text>
            <Text style={styles.objectMeta}>
              {model
                ? `Size: ${model.boundingBox.x} × ${model.boundingBox.y} × ${model.boundingBox.z} mm\nVolume: ${model.volumeCm3.toFixed(2)} cm³`
                : 'Dimensions and volume appear after model processing.'}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionLabel}>Material</Text>
        <View style={styles.materialRow}>
          {MATERIALS.map((option) => (
            <Pressable
              key={option}
              onPress={() => setMaterial(option)}
              style={({ pressed }) => [styles.materialTile, material === option && styles.tileActive, pressed && styles.pressed]}
            >
              <Text style={[styles.materialName, material === option && styles.tileTextActive]}>{option}</Text>
              <Text style={[styles.materialRate, material === option && styles.tileTextActive]}>{MATERIAL_RATES[option]}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.sectionLabel}>Color</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.colorRow}>
          {COLORS.map((option) => (
            <Pressable
              key={option.name}
              accessibilityLabel={option.name}
              onPress={() => setColor(option.name)}
              style={[
                styles.swatch,
                {
                  backgroundColor: option.hex,
                  borderColor:
                    option.name === 'Black' && mode === 'dark' ? colors.border : option.border,
                },
                color === option.name && styles.swatchSelected,
              ]}
            />
          ))}
        </ScrollView>

        <Text style={styles.sectionLabel}>Quality</Text>
        <View style={styles.qualityRow}>
          {QUALITIES.map((option) => (
            <Pressable
              key={option}
              onPress={() => setQuality(option)}
              style={({ pressed }) => [styles.qualityTile, quality === option && styles.tileActive, pressed && styles.pressed]}
            >
              <Text style={[styles.qualityName, quality === option && styles.tileTextActive]}>{QUALITY_COPY[option].title}</Text>
              <Text style={[styles.qualityLayers, quality === option && styles.tileTextActive]}>{QUALITY_COPY[option].layers}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.sectionLabel}>Quantity</Text>
        <View style={styles.quantityRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Decrease quantity"
            onPress={() => setQuantity((q) => Math.max(1, q - 1))}
            style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}
          >
            <Icon name={icons.minus} size={20} color={colors.text} />
          </Pressable>
          <Text style={[styles.quantityValue, tabularFigures]}>{quantity}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Increase quantity"
            onPress={() => setQuantity((q) => q + 1)}
            style={({ pressed }) => [styles.stepButton, styles.stepButtonActive, pressed && styles.pressed]}
          >
            <Icon name={icons.plus} size={20} color={colors.onAccent} />
          </Pressable>
        </View>

        <Text style={styles.sectionLabel}>Payment</Text>
        <View style={styles.qualityRow}>
          {(
            [
              { key: 'CASH_ON_PICKUP', title: 'Cash on pickup', detail: 'Pay at handoff' },
              { key: 'PROMPTPAY', title: 'PromptPay', detail: 'Transfer at pickup' },
            ] as const
          ).map((option) => (
            <Pressable
              key={option.key}
              accessibilityRole="button"
              accessibilityState={{ selected: paymentMethod === option.key }}
              onPress={() => setPaymentMethod(option.key)}
              style={({ pressed }) => [
                styles.qualityTile,
                paymentMethod === option.key && styles.tileActive,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.qualityName, paymentMethod === option.key && styles.tileTextActive]}>
                {option.title}
              </Text>
              <Text
                style={[styles.qualityLayers, paymentMethod === option.key && styles.tileTextActive]}
              >
                {option.detail}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.priceCard}>
          <SpecLabel>{directOrder ? 'ESTIMATED PRICE' : 'ESTIMATE'}</SpecLabel>
          <Text style={styles.priceValue}>
            {directOrder
              ? finalPrice === null
                ? 'Calculating…'
                : formatMoney(finalPrice)
              : loadingEstimate
                ? 'Calculating…'
                : estimate === null
                  ? '—'
                  : formatMoney(estimate)}
          </Text>
          {directOrder ? (
            <>
              <Text style={styles.estimateNote}>
                {stringParam(params.providerName) || 'Selected provider'} ·{' '}
                {formatDistanceAway(distanceKm)}
              </Text>
              <View style={styles.quoteRow}>
                <Text style={styles.quoteLabel}>
                  {providerEstimate > 0 ? 'Provider base cost' : 'Print cost'}
                </Text>
                <Text style={styles.quoteValue}>
                  {formatMoney(providerEstimate > 0 ? providerEstimate : printCost ?? 0)}
                </Text>
              </View>
              <View style={styles.quoteRow}>
                <Text style={styles.quoteLabel}>Quantity · quality</Text>
                <Text style={styles.quoteValue}>
                  ×{quantity} · {QUALITY_COPY[quality].title}
                </Text>
              </View>
              <View style={styles.quoteRow}>
                <Text style={styles.quoteLabel}>Model volume</Text>
                <Text style={styles.quoteValue}>
                  {model ? model.volumeCm3.toFixed(2) : '—'} cm³
                </Text>
              </View>
              {providerEstimate === 0 && minimumOrder > (printCost ?? 0) ? (
                <View style={styles.quoteRow}>
                  <Text style={styles.quoteLabel}>Minimum order applied</Text>
                  <Text style={styles.quoteValue}>{formatMoney(minimumOrder)}</Text>
                </View>
              ) : null}
              <Text style={styles.estimateNote}>
                This is an estimate only; final price is confirmed by the provider.
              </Text>
            </>
          ) : (
            <Text style={styles.estimateNote}>Final price is confirmed by the provider.</Text>
          )}
          {directOrder ? null : estimateError ? <Text accessibilityRole="alert" style={styles.error}>{estimateError}</Text> : null}
          {providerIssue ? <Text accessibilityRole="alert" style={styles.error}>{providerIssue}</Text> : null}
          {placeError ? <Text accessibilityRole="alert" style={styles.error}>{placeError}</Text> : null}
        </View>

        <View style={{ height: 110 }} />
      </ScrollView>

      <View style={[styles.bottomBar, { bottom: Math.max(12, insets.bottom + 8) }]}>
        <Button
          title={buttonTitle}
          size="sm"
          labelSize="md"
          loading={placing}
          disabled={
            directOrder
              ? !model || Boolean(providerIssue) || finalPrice === null || placing
              : !model || loadingModel
          }
          onPress={directOrder ? () => void placeWithProvider() : findProviders}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24, gap: 14 },
  intro: { gap: 6 },
  title: { fontFamily: fonts.displayBold, fontSize: 27, lineHeight: 33, color: colors.text },
  subtitle: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 17, color: colors.muted },
  estimateNote: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.muted },
  pressed: { opacity: 0.85 },
  viewer: {
    height: 340,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surfaceSubtle,
  },
  info: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
  error: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.danger },
  sectionLabel: { fontFamily: fonts.display, fontSize: 17, lineHeight: 22, color: palette.ink, marginTop: 2 },

  objectCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: palette.soft, borderWidth: 1, borderColor: palette.border, borderRadius: radius.md, padding: 14 },
  objectThumb: { width: 84, height: 76, borderRadius: radius.sm, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  objectCopy: { flex: 1, gap: 4 },
  objectName: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: palette.ink },
  objectMeta: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 15, color: colors.muted, ...tabularFigures },

  materialRow: { flexDirection: 'row', gap: 8 },
  materialTile: { flex: 1, minHeight: 70, borderRadius: radius.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: palette.border, paddingVertical: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', gap: 2 },
  materialName: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 17, color: colors.text },
  materialRate: { fontFamily: fonts.mono, fontSize: 10, lineHeight: 14, color: colors.muted, ...tabularFigures },

  colorRow: { gap: 10, paddingVertical: 2 },
  swatch: { width: 28, height: 28, borderRadius: radius.pill, borderWidth: 2 },
  swatchSelected: { borderWidth: 4, borderColor: colors.accent },

  qualityRow: { flexDirection: 'row', gap: 8 },
  qualityTile: { flex: 1, minHeight: 66, borderRadius: radius.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: palette.border, paddingVertical: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', gap: 2 },
  qualityName: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 17, color: colors.text },
  qualityLayers: { fontFamily: fonts.mono, fontSize: 10, lineHeight: 14, color: colors.muted },

  tileActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  tileTextActive: { color: colors.onAccent },

  quantityRow: { minHeight: 44, borderRadius: radius.sm, backgroundColor: palette.soft, borderWidth: 1, borderColor: palette.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
  stepButton: { width: 40, minHeight: 40, borderRadius: radius.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: palette.border, alignItems: 'center', justifyContent: 'center' },
  stepButtonActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  quantityValue: { fontFamily: fonts.monoBold, fontSize: 16, lineHeight: 21, color: palette.ink, ...tabularFigures },

  priceCard: { backgroundColor: colors.accentSoft, borderWidth: 0, borderRadius: radius.md, padding: 18, gap: 14 },
  priceLabel: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: palette.ink },
  priceValue: { fontFamily: fonts.monoBold, fontSize: 24, lineHeight: 30, color: palette.accent, ...tabularFigures },
  quoteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  quoteLabel: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
  quoteValue: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 18, color: colors.text, ...tabularFigures },

  bottomBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 12,
    minHeight: 76,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
});
