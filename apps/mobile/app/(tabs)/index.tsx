import * as Location from 'expo-location';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { StyleSheet } from '../../lib/themed-style-sheet';
import {
  AppHeader,
  Button,
  EmptyView,
  ErrorView,
  LoadingView,
  Screen,
  StatusPill,
} from '../../components/ui';
import { Icon, icons } from '../../components/icons';
import { api } from '../../lib/api';
import { timeBasedGreeting } from '../../lib/format';
import { fonts } from '../../lib/fonts';
import { makerRouteParams } from '../../lib/maker-route';
import { colors, radius, spacing } from '../../lib/theme';
import { useTheme } from '../../lib/theme-context';
import type { Printer } from '../../lib/types';

const LOCATION = { lat: 13.8708, lng: 100.6053 };

export default function HomeScreen() {
  const router = useRouter();
  useTheme();
  const [printers, setPrinters] = useState<Printer[]>([]);
  const [origin, setOrigin] = useState(LOCATION);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      let coords = LOCATION;
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status === 'granted') {
          const pos =
            (await Location.getLastKnownPositionAsync()) ??
            (await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            }));
          if (pos) {
            coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            setOrigin(coords);
          }
        }
      } catch {
        // Fall back to default origin if location is unavailable.
      }
      const result = await api.getPrinters({ ...coords, sort: 'nearest' });
      setPrinters(result.printers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load nearby printers');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const chooseDesign = () => router.push('/upload' as never);
  const query = search.trim().toLowerCase();
  const visible = printers.filter(
    (p) =>
      !query ||
      p.name.toLowerCase().includes(query) ||
      (p.model_name ?? '').toLowerCase().includes(query) ||
      (p.materials ?? []).some((m) => m.toLowerCase().includes(query)),
  );

  return (
    <Screen>
      <AppHeader />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={colors.accent}
          />
        }
      >
        <View style={styles.intro}>
          <Text style={styles.greeting}>{timeBasedGreeting()}</Text>
          <Text style={styles.headline}>Turn Your 3D Ideas{'\n'}Into Reality.</Text>
        </View>

        <View style={styles.searchBox}>
          <Icon name={icons.search} size={20} color={colors.accent} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search printers, materials, models"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Search printers and materials"
            autoCorrect={false}
            autoCapitalize="none"
            autoComplete="off"
            style={styles.searchInput}
            returnKeyType="search"
            onSubmitEditing={() =>
              router.push({
                pathname: '/nearby',
                params: search.trim() ? { q: search.trim() } : {},
              } as never)
            }
          />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Upload a 3D model"
          onPress={chooseDesign}
          style={({ pressed }) => [styles.uploadCard, pressed && styles.pressed]}
        >
          <View style={styles.uploadIcon}><Icon name={icons.plus} size={28} color={colors.accent} /></View>
          <View style={styles.uploadCopy}>
            <Text style={styles.uploadTitle}>Upload</Text>
            <Text style={styles.uploadMeta}>STL or OBJ · up to 50 MB</Text>
          </View>
          <Icon name={icons.chevronRight} size={18} color={colors.muted} />
        </Pressable>

        {error ? (
          <ErrorView title="Could not load printers" message={error} onRetry={() => void load()} />
        ) : null}

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Nearby printers</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="See nearby printers"
            onPress={() => router.push('/nearby' as never)}
            hitSlop={spacing.sm}
          >
            <Text style={styles.seeAll}>View list</Text>
          </Pressable>
        </View>

        {loading ? (
          <LoadingView label="Finding nearby printers…" />
        ) : (
          visible.slice(0, 4).map((printer) => (
            <Pressable
              key={printer.id}
              accessibilityRole="button"
              accessibilityLabel={`Choose ${printer.name}`}
              onPress={() =>
                router.push({
                  pathname: '/maker/[id]',
                  params: makerRouteParams(printer, origin),
                } as never)
              }
              style={({ pressed }) => [styles.printerCard, pressed && styles.pressed]}
            >
              <View style={styles.printerIcon}>
                <Icon name={icons.printer} size={20} color={colors.accent} />
              </View>
              <View style={styles.printerDetails}>
                <Text style={styles.printerName}>{printer.name}</Text>
                <Text style={styles.printerMeta}>
                  {printer.distance_km !== null ? `${printer.distance_km.toFixed(1)} km away` : 'Nearby'}
                  {' · '}{printer.printer_count} printers
                </Text>
              </View>
              <StatusPill label="AVAILABLE" tone="done" />
            </Pressable>
          ))
        )}

        {!loading && visible.length === 0 ? (
          <EmptyView
            title="No matching printers"
            message="Try a different search, or upload a model to see makers that can print it."
            action={<Button title="Upload a model" onPress={chooseDesign} />}
          />
        ) : null}
        <View style={{ height: 96 }} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 96, gap: 14 },
  pressed: { opacity: 0.85 },
  intro: { gap: 6 },
  greeting: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted },
  headline: { fontFamily: fonts.displayBold, fontSize: 27, lineHeight: 33, color: colors.text },

  searchBox: {
    minHeight: 48,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 10,
  },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.text, padding: 0 },

  uploadCard: {
    minHeight: 74,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
  },
  uploadIcon: { width: 42, height: 42, borderRadius: radius.sm, backgroundColor: colors.surfaceSubtle, alignItems: 'center', justifyContent: 'center' },
  uploadCopy: { flex: 1, gap: 3 },
  uploadTitle: { fontFamily: fonts.display, fontSize: 18, lineHeight: 23, color: colors.text },
  uploadMeta: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 15, color: colors.muted },

  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontFamily: fonts.display, fontSize: 17, lineHeight: 22, color: colors.text },
  seeAll: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.link },

  printerCard: {
    minHeight: 74,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  printerIcon: { width: 42, height: 42, borderRadius: radius.sm, backgroundColor: colors.surfaceSubtle, alignItems: 'center', justifyContent: 'center' },
  printerDetails: { flex: 1, gap: 4 },
  printerName: { fontFamily: fonts.display, fontSize: 15, lineHeight: 20, color: colors.text },
  printerMeta: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 15, color: colors.muted },
});
