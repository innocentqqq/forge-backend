import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { StyleSheet } from '../../lib/themed-style-sheet';
import {
  AppHeader,
  Card,
  CardTitle,
  Caption,
  ErrorView,
  LoadingView,
  MonoText,
  Screen,
  SpecLabel,
  StatusPill,
  tabularFigures,
} from '../../components/ui';
import { ModelUploadPanel } from '../../components/model-upload-panel';
import { api } from '../../lib/api';
import { formatDistanceAway, formatDistanceKm } from '../../lib/format';
import { fonts } from '../../lib/fonts';
import { colors, layout } from '../../lib/theme';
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

  const parsedRouteDistance = Number(firstParam(routeDistanceKm));
  const resolvedDistanceKm =
    printer.distance_km ??
    (Number.isFinite(parsedRouteDistance) && firstParam(routeDistanceKm).trim() !== ''
      ? parsedRouteDistance
      : null);

  return (
    <Screen>
      <AppHeader back />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <SpecLabel>PRINTER DETAILS</SpecLabel>
          <View style={styles.titleRow}>
            <Text style={styles.pageTitle} numberOfLines={2}>{printer.name}</Text>
            <StatusPill label="AVAILABLE" tone="done" />
          </View>
          <MonoText style={styles.subtitle}>
            {printer.model_name ?? 'FDM printer'} · FDM ·{' '}
            {formatDistanceAway(resolvedDistanceKm)}
          </MonoText>
          <Caption>{printer.location_details ?? 'Pickup details unavailable'}</Caption>
        </View>

        <Card variant="soft" style={styles.summary}>
          <Stat label="Distance" value={formatDistanceKm(resolvedDistanceKm)} />
          <Stat label="ETA" value={`${Number(printer.est_completion_hours_per_unit).toFixed(1)} h`} />
          <Stat label="Printers" value={String(printer.printer_count)} />
        </Card>

        {printer.contact_info?.phone || printer.contact_info?.email ? (
          <Card>
            <CardTitle>Contact</CardTitle>
            {printer.contact_info?.phone ? (
              <MonoText>{printer.contact_info.phone}</MonoText>
            ) : null}
            {printer.contact_info?.email ? (
              <MonoText>{printer.contact_info.email}</MonoText>
            ) : null}
          </Card>
        ) : null}

        <Card style={styles.uploadCard}>
          <SpecLabel>REQUEST A PRINT</SpecLabel>
          <Caption>Choose a model to continue with this provider.</Caption>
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
      <Caption>{label}</Caption>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.gutter, paddingTop: 16, paddingBottom: 96, gap: 14 },
  intro: { gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pageTitle: { flex: 1, fontFamily: fonts.display, fontSize: 24, lineHeight: 30, color: colors.text },
  subtitle: { fontSize: 11, lineHeight: 16 },

  summary: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, gap: 2 },
  statValue: {
    fontFamily: fonts.monoBold,
    fontSize: 18,
    lineHeight: 23,
    color: colors.text,
    ...tabularFigures,
  },

  uploadCard: { gap: 12 },
});
