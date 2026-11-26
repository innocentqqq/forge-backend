import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { StyleSheet } from '../../lib/themed-style-sheet';
import {
  AppHeader,
  Card,
  ErrorView,
  LoadingView,
  ModeBadge,
  Screen,
  SpecLabel,
  StatusPill,
  tabularFigures,
} from '../../components/ui';
import { ModelUploadPanel } from '../../components/model-upload-panel';
import { api } from '../../lib/api';
import { formatDistanceAway, formatDistanceKm } from '../../lib/format';
import { fonts } from '../../lib/fonts';
import { colors, radius, shadow } from '../../lib/theme';
import type { Printer } from '../../lib/types';

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export default function PrinterDetailScreen() {
  const { id, providerEstimate, providerName, distanceKm: routeDistanceKm } =
    useLocalSearchParams<{
      id: string;
      providerEstimate?: string;
      providerName?: string;
      distanceKm?: string;
    }>();
  const router = useRouter();
  const [printer, setPrinter] = useState<Printer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      setPrinter((await api.getPrinter(id)).printer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load printer');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (loading) {
    return (
      <Screen>
        <AppHeader back />
        <LoadingView label="Loading printer…" />
      </Screen>
    );
  }

  if (error || !printer) {
    return (
      <Screen>
        <AppHeader back />
        <ErrorView message={error ?? 'Printer not found'} onRetry={() => void load()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <AppHeader back />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.modeRow}>
          <ModeBadge mode="customer" />
        </View>
        <View style={styles.intro}>
          <SpecLabel>PRINTER DETAILS</SpecLabel>
          <View style={styles.titleRow}>
            <Text style={styles.pageTitle} numberOfLines={2}>{printer.name}</Text>
            <StatusPill label="AVAILABLE" tone="done" />
          </View>
          <Text style={styles.subtitle}>
            {printer.model_name ?? 'FDM printer'} · FDM ·{' '}
            {formatDistanceAway(printer.distance_km)}
          </Text>
          <Text style={styles.location}>{printer.location_details ?? 'Pickup details unavailable'}</Text>
        </View>

        <View style={styles.summary}>
          <Stat label="Distance" value={formatDistanceKm(printer.distance_km)} />
          <Stat label="ETA" value={`${Number(printer.est_completion_hours_per_unit).toFixed(1)} h`} />
          <Stat label="Printers" value={String(printer.printer_count)} />
        </View>

        {printer.contact_info?.phone || printer.contact_info?.email ? (
          <Card>
            <Text style={styles.cardTitle}>Contact</Text>
            {printer.contact_info?.phone ? <Text style={styles.contactLine}>{printer.contact_info.phone}</Text> : null}
            {printer.contact_info?.email ? <Text style={styles.contactLine}>{printer.contact_info.email}</Text> : null}
          </Card>
        ) : null}

        <Card style={styles.uploadCard}>
          <SpecLabel>REQUEST A PRINT</SpecLabel>
          <Text style={styles.uploadHint}>Choose a model to continue with this provider.</Text>
          <ModelUploadPanel
            stepLabel="CHOOSE MODEL"
            onUploaded={(model) =>
              router.replace({
                pathname: '/print-settings',
                params: {
                  modelId: model.id,
                  fileName: model.fileName,
                  // /providers returns provider IDs, while this screen is a
                  // printer ID. Use the linked provider ID when the API gives
                  // us one so order creation targets the public provider.
                  providerId: printer.provider_id ?? id,
                  providerName: firstParam(providerName) || printer.name,
                  providerEstimate: firstParam(providerEstimate),
                  distanceKm:
                    firstParam(routeDistanceKm) ||
                    (printer.distance_km === null || printer.distance_km === undefined
                      ? ''
                      : String(printer.distance_km)),
                  priceFactor: String(printer.price_factor ?? 1),
                  pricePerCm3:
                    printer.price_per_cm3 === null || printer.price_per_cm3 === undefined
                      ? ''
                      : String(printer.price_per_cm3),
                  minimumOrder:
                    printer.minimum_order === null || printer.minimum_order === undefined
                      ? ''
                      : String(printer.minimum_order),
                  buildX: printer.build_volume ? String(printer.build_volume.x) : '',
                  buildY: printer.build_volume ? String(printer.build_volume.y) : '',
                  buildZ: printer.build_volume ? String(printer.build_volume.z) : '',
                  materials: printer.materials?.join(',') ?? '',
                },
              })
            }
          />
        </Card>

        <View style={{ height: 24 }} />
      </ScrollView>
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 16 },
  modeRow: { alignItems: 'flex-end' },
  intro: { gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pageTitle: { flex: 1, fontFamily: fonts.displayBold, fontSize: 26, lineHeight: 32, color: colors.text },
  subtitle: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, color: colors.muted },
  location: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },

  summary: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.md,
    padding: 14,
    flexDirection: 'row',
    gap: 12,
    ...shadow.card,
  },
  stat: { flex: 1, gap: 2 },
  statValue: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20.8, color: colors.text, ...tabularFigures },
  statLabel: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16.8, color: colors.muted },

  cardTitle: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 20.8, color: colors.text },
  contactLine: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18.2, color: colors.muted },

  uploadCard: { gap: 12 },
  uploadHint: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
});
