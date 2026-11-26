import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { AppHeader, Button, ModeBadge, Screen, SpecLabel, tabularFigures } from '../components/ui';
import { Icon, icons } from '../components/icons';
import { ModelViewer } from '../components/ModelViewer';
import { api, USE_MOCK_API } from '../lib/api';
import { resolveViewerSource } from '../lib/model-preview';
import { formatMoney } from '../lib/format';
import { fonts } from '../lib/fonts';
import { colors, radius, sectionPalettes, shadow } from '../lib/theme';
import type { ModelDetails } from '../lib/marketplace-types';
import { MATERIALS, QUALITIES, type Material, type Quality } from '../lib/types';

const palette = sectionPalettes.configure;

const COLORS = [
  { name: 'White', hex: '#FFFFFF', border: '#0066FF' },
  { name: 'Black', hex: '#000000', border: '#000000' },
  { name: 'Blue', hex: '#5261FF', border: '#5261FF' },
  { name: 'Red', hex: '#FF0000', border: '#FF0000' },
  { name: 'Green', hex: '#00CE1F', border: '#00CE1F' },
  { name: 'Orange', hex: '#FF7700', border: '#FF7700' },
  { name: 'Purple', hex: '#9500F9', border: '#9500F9' },
];

const QUALITY_COPY: Record<Quality, { title: string; layers: string }> = {
  DRAFT: { title: 'Draft', layers: '0.2mm Layers' },
  STANDARD: { title: 'Standard', layers: '0.15mm Layers' },
  HIGH: { title: 'High', layers: '0.1mm Layers' },
};

const MATERIAL_RATES: Record<Material, string> = {
  PLA: '฿0.05/cm³',
  ABS: '฿0.07/cm³',
  PETG: '฿0.08/cm³',
  TPU: '฿0.12/cm³',
};

export default function PrintSettingsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    modelId?: string;
    fileName?: string;
    providerId?: string;
    providerName?: string;
  }>();
  const [material, setMaterial] = useState<Material>('PLA');
  const [quality, setQuality] = useState<Quality>('STANDARD');
  const [color, setColor] = useState('White');
  const [quantity, setQuantity] = useState(1);
  const [model, setModel] = useState<ModelDetails | null>(null);
  const [modelError, setModelError] = useState('');
  const [estimate, setEstimate] = useState<number | null>(null);
  const [loadingEstimate, setLoadingEstimate] = useState(true);
  const [estimateError, setEstimateError] = useState('');
  const [viewerInteracting, setViewerInteracting] = useState(false);
  const [providerPrice, setProviderPrice] = useState<number | null>(null);
  const [providerReady, setProviderReady] = useState(false);
  const [providerError, setProviderError] = useState('');
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState('');

  const directOrder = Boolean(params.providerId);
  const loadingModel = Boolean(params.modelId) && !model && !modelError;
  const preview = model ? resolveViewerSource(model) : null;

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

  // A provider reached from its public profile already knows who will print
  // the model. Resolve the provider-specific price instead of sending the
  // customer back to the provider comparison list.
  useEffect(() => {
    if (!directOrder || !model || !params.providerId) return;
    let active = true;

    const loadProviderPrice = async () => {
      setProviderPrice(null);
      setProviderReady(false);
      setProviderError('');
      try {
        const providers = await api.getProviders({
          modelId: model.id,
          material,
          sort: 'nearest',
        });
        if (!active) return;
        const match = providers.find((provider) => provider.id === params.providerId);
        if (!match) {
          setProviderError('This provider cannot print that material or the model does not fit.');
          return;
        }
        if (!match.fits) {
          setProviderError('This model is larger than the provider’s build volume.');
          return;
        }
        setProviderPrice(match.estimate);
        setProviderReady(true);
      } catch (err) {
        if (active) {
          setProviderError(err instanceof Error ? err.message : 'Could not confirm the provider price.');
        }
      }
    };

    void loadProviderPrice();
    return () => { active = false; };
  }, [directOrder, model, material, params.providerId]);

  const placeWithProvider = async () => {
    if (!params.modelId || !params.providerId || !providerReady) return;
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
      });
      if (USE_MOCK_API) {
        router.replace(`/order/${order.id}`);
      } else {
        router.replace({
          pathname: '/order-confirmation',
          params: {
            orderId: order.id,
            orderNumber: order.order_number,
            printer: params.providerName ?? 'Your provider',
            eta: order.eta ?? '',
            status: order.status ?? '',
            price: providerPrice === null ? '' : String(providerPrice),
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
        infill: '20',
      },
    });

  const buttonTitle = directOrder
    ? placing
      ? 'Placing order…'
      : providerPrice !== null
        ? `Place order · ${formatMoney(providerPrice)}`
        : 'Place order'
    : 'Find Nearby Printers';

  return (
    <Screen>
      <AppHeader back section="configure" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!viewerInteracting}
      >
        <View style={styles.modeRow}>
          <ModeBadge mode="customer" />
        </View>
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
              onInteractionChange={setViewerInteracting}
            />
          </View>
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
                { backgroundColor: option.hex, borderColor: color === option.name ? colors.accent : option.border },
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

        <View style={styles.priceCard}>
          <SpecLabel>{directOrder ? 'FINAL PRICE' : 'ESTIMATE'}</SpecLabel>
          <Text style={styles.priceValue}>
            {directOrder
              ? providerPrice === null
                ? providerError
                  ? '—'
                  : 'Checking…'
                : formatMoney(providerPrice)
              : loadingEstimate
                ? 'Calculating…'
                : estimate === null
                  ? '—'
                  : formatMoney(estimate)}
          </Text>
          <Text style={styles.estimateNote}>
            {directOrder
              ? `Confirmed with ${params.providerName ?? 'this provider'} before they accept.`
              : 'Final price is confirmed by the provider.'}
          </Text>
          {directOrder ? null : estimateError ? <Text accessibilityRole="alert" style={styles.error}>{estimateError}</Text> : null}
          {providerError ? <Text accessibilityRole="alert" style={styles.error}>{providerError}</Text> : null}
          {placeError ? <Text accessibilityRole="alert" style={styles.error}>{placeError}</Text> : null}
        </View>

        <View style={{ height: 110 }} />
      </ScrollView>

      <View style={styles.bottomBar}>
        <Button
          title={buttonTitle}
          size="sm"
          labelSize="md"
          loading={placing}
          disabled={
            directOrder
              ? !providerReady || placing || !model
              : !model || loadingModel
          }
          onPress={directOrder ? () => void placeWithProvider() : findProviders}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, gap: 12 },
  modeRow: { alignItems: 'flex-end' },
  intro: { gap: 6 },
  title: { fontFamily: fonts.displayBold, fontSize: 26, lineHeight: 32, color: colors.text },
  subtitle: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 17, color: colors.muted },
  estimateNote: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.muted },
  pressed: { opacity: 0.85 },
  viewer: { height: 280, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.bg },
  info: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18.2, color: colors.muted },
  error: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18.2, color: colors.danger },
  sectionLabel: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20.8, color: palette.ink, marginTop: 4 },

  objectCard: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: palette.soft, borderWidth: 1, borderColor: palette.border, borderRadius: radius.sm, padding: 13 },
  objectThumb: { width: 95, height: 88, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...shadow.raised },
  objectCopy: { flex: 1, gap: 8 },
  objectName: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20.8, color: palette.ink },
  objectMeta: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16.8, color: colors.muted, ...tabularFigures },

  materialRow: { flexDirection: 'row', gap: 8 },
  materialTile: { flex: 1, height: 74, borderRadius: radius.md, backgroundColor: palette.soft, borderWidth: 1, borderColor: palette.border, alignItems: 'center', justifyContent: 'center', gap: 6 },
  materialName: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20.8, color: colors.text },
  materialRate: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18.2, color: colors.text, ...tabularFigures },

  colorRow: { gap: 8, paddingVertical: 2 },
  swatch: { width: 46, height: 46, borderRadius: radius.pill, borderWidth: 3 },
  swatchSelected: { borderWidth: 3 },

  qualityRow: { flexDirection: 'row', gap: 13 },
  qualityTile: { flex: 1, height: 71, borderRadius: radius.md, backgroundColor: palette.soft, borderWidth: 1, borderColor: palette.border, alignItems: 'center', justifyContent: 'center', gap: 6 },
  qualityName: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20.8, color: colors.text },
  qualityLayers: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18.2, color: colors.text },

  tileActive: { backgroundColor: colors.accent },
  tileTextActive: { color: colors.onAccent },

  quantityRow: { minHeight: 45, borderRadius: radius.sm, backgroundColor: palette.soft, borderWidth: 1, borderColor: palette.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 9 },
  stepButton: { width: 44, minHeight: 44, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...shadow.raised },
  stepButtonActive: { backgroundColor: colors.accent },
  quantityValue: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20.8, color: palette.ink, ...tabularFigures },

  priceCard: { backgroundColor: palette.soft, borderWidth: 1, borderColor: palette.border, borderRadius: radius.sm, padding: 12, gap: 6, minHeight: 116 },
  priceLabel: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20.8, color: palette.ink },
  priceValue: { fontFamily: fonts.monoBold, fontSize: 28, lineHeight: 34, color: palette.accent, ...tabularFigures },

  bottomBar: {
    position: 'absolute',
    left: 15,
    right: 15,
    bottom: 20,
    height: 84,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.soft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 17,
  },
});
