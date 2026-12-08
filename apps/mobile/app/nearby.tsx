import * as Location from 'expo-location';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from '../lib/themed-style-sheet';
import {
  AppHeader,
  BottomNavigation,
  Button,
  EmptyView,
  ErrorView,
  LoadingView,
  Screen,
  SpecLabel,
  StatusPill,
  type BottomNavKey,
} from '../components/ui';
import { Icon, icons } from '../components/icons';
import LocationMap from '../components/location-map';
import type { LocationCoordinate } from '../components/location-map.types';
import { api } from '../lib/api';
import { formatDistanceAway } from '../lib/format';
import { fonts } from '../lib/fonts';
import { makerRouteParams } from '../lib/maker-route';
import { colors, radius } from '../lib/theme';
import type { Material, Printer } from '../lib/types';

const LOCATION = { lat: 13.8708, lng: 100.6053 };
const DEFAULT_CENTER: LocationCoordinate = {
  latitude: LOCATION.lat,
  longitude: LOCATION.lng,
};

const MATERIAL_FILTERS: ('ALL' | Material)[] = ['ALL', 'PLA', 'PETG', 'ABS', 'TPU'];

const CUSTOMER_ROUTES: Record<BottomNavKey, string> = {
  discover: '/',
  nearby: '/nearby',
  upload: '/upload',
  orders: '/orders',
  profile: '/profile',
};

export default function NearbyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [printers, setPrinters] = useState<Printer[]>([]);
  const [prevQ, setPrevQ] = useState(q);
  const [search, setSearch] = useState(typeof q === 'string' ? q : '');
  const [material, setMaterial] = useState<'ALL' | Material>('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [center, setCenter] = useState<LocationCoordinate>(DEFAULT_CENTER);
  const [areaLabel, setAreaLabel] = useState('Bangkok, Thailand');
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  if (q !== prevQ) {
    setPrevQ(q);
    if (typeof q === 'string' && q.trim()) {
      setSearch(q);
    }
  }

  const load = useCallback(
    async (coordinate: LocationCoordinate = center, refresh = false) => {
      if (refresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const result = await api.getPrinters({
          lat: coordinate.latitude,
          lng: coordinate.longitude,
          sort: 'nearest',
        });
        setPrinters(result.printers);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load nearby printers');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [center],
  );

  useFocusEffect(useCallback(() => { void load(center); }, [load, center]));

  const locateMe = async () => {
    setLocating(true);
    setLocationError(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setLocationError('Allow location access to center the map on your position.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const next = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      setCenter(next);
      try {
        const places = await Location.reverseGeocodeAsync(next);
        const place = places[0];
        const parts = [place?.district ?? place?.subregion ?? place?.city, place?.country].filter(
          Boolean,
        );
        if (parts.length > 0) setAreaLabel(parts.join(', '));
      } catch {
        setAreaLabel('Current location');
      }
      await load(next, true);
    } catch {
      setLocationError('Could not get your location. You can still browse the printers below.');
    } finally {
      setLocating(false);
    }
  };

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return printers.filter((printer) => {
      const matchesQuery =
        !query ||
        printer.name.toLowerCase().includes(query) ||
        (printer.model_name ?? '').toLowerCase().includes(query) ||
        (printer.materials ?? []).some((m) => m.toLowerCase().includes(query));
      const matchesMaterial = material === 'ALL' || (printer.materials ?? []).includes(material);
      return matchesQuery && matchesMaterial;
    });
  }, [printers, search, material]);

  const markers = useMemo(
    () =>
      visible.map((printer) => ({
        coordinate: { latitude: printer.lat, longitude: printer.lng },
        title: printer.name,
      })),
    [visible],
  );

  return (
    <Screen>
      <AppHeader back section="providers" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(center, true)}
            tintColor={colors.accent}
          />
        }
      >
        <View style={styles.intro}>
          <SpecLabel>NEARBY</SpecLabel>
          <Text style={styles.title}>Printers near you</Text>
          <Text style={styles.subtitle}>{areaLabel} · {printers.length} available printers</Text>
        </View>

        <View style={styles.searchBox}>
          <Icon name={icons.search} size={19} color={colors.accent} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search a printer or machine"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Search nearby printers"
            autoCorrect={false}
            autoCapitalize="none"
            autoComplete="off"
            style={styles.searchInput}
            returnKeyType="search"
          />
        </View>

        <View style={styles.mapPanel} accessibilityLabel={`Map with ${visible.length} available printers`}>
          <View style={styles.mapHeader}>
            <SpecLabel>MAP · {visible.length} AVAILABLE PRINTERS</SpecLabel>
            <Button
              title="My location"
              size="sm"
              labelSize="sm"
              variant="secondary"
              loading={locating}
              onPress={() => void locateMe()}
            />
          </View>
          <View style={styles.mapWrap}>
            <LocationMap
              coordinate={center}
              onCoordinateChange={setCenter}
              markers={markers}
              interactive={false}
              onMarkerPress={(index) => {
                const printer = visible[index];
                if (printer) {
                  router.push({
                    pathname: '/maker/[id]',
                    params: makerRouteParams(printer, {
                      lat: center.latitude,
                      lng: center.longitude,
                    }),
                  } as never);
                }
              }}
            />
          </View>
          {locationError ? <Text style={styles.locationError}>{locationError}</Text> : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {MATERIAL_FILTERS.map((option) => (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityLabel={`Filter by ${option === 'ALL' ? 'all materials' : option}`}
              accessibilityState={{ selected: material === option }}
              onPress={() => setMaterial(option)}
              style={[
                styles.filterChip,
                material === option && styles.filterChipActive,
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  material === option && styles.filterChipTextActive,
                ]}
              >
                {option === 'ALL' ? 'All' : option}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {error ? (
          <ErrorView title="Could not load printers" message={error} onRetry={() => void load()} />
        ) : null}

        {loading ? (
          <LoadingView label="Finding printers nearby…" />
        ) : visible.length === 0 ? (
          <EmptyView
            title="No printers match"
            message="Try another material or clear the search to see every nearby maker."
            action={
              <Button
                title="Clear filters"
                size="sm"
                onPress={() => {
                  setSearch('');
                  setMaterial('ALL');
                }}
              />
            }
          />
        ) : (
          visible.map((printer) => (
            <Pressable
              key={printer.id}
              accessibilityRole="button"
              accessibilityLabel={`View ${printer.name}`}
              onPress={() =>
                router.push({
                  pathname: '/maker/[id]',
                  params: makerRouteParams(printer, {
                    lat: center.latitude,
                    lng: center.longitude,
                  }),
                } as never)
              }
              style={({ pressed }) => [styles.printerCard, pressed && styles.pressed]}
            >
              <View style={styles.printerIcon}>
                <Icon name={icons.printer} size={21} color={colors.accent} />
              </View>
              <View style={styles.printerCopy}>
                <Text style={styles.printerName} numberOfLines={1}>{printer.name}</Text>
                <Text style={styles.printerMeta} numberOfLines={1}>
                  {printer.model_name ?? 'FDM printer'} · {printer.printer_count} printer
                  {printer.printer_count === 1 ? '' : 's'}
                </Text>
                <Text style={styles.printerDistance}>
                  {formatDistanceAway(printer.distance_km)}
                </Text>
              </View>
              <StatusPill label="AVAILABLE" tone="done" />
            </Pressable>
          ))
        )}

        <View style={{ height: 92 }} />
      </ScrollView>

      <View style={[styles.navWrap, { bottom: Math.max(12, insets.bottom + 8) }]}>
        <BottomNavigation
          active="nearby"
          onPress={(key) => router.navigate(CUSTOMER_ROUTES[key] as never)}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 96, gap: 14 },
  pressed: { opacity: 0.85 },
  intro: { gap: 5 },
  title: { fontFamily: fonts.displayBold, fontSize: 27, lineHeight: 33, color: colors.text },
  subtitle: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, color: colors.muted },

  searchBox: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 10,
  },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.text, padding: 0 },

  mapPanel: {
    height: 320,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: 12,
    gap: 10,
    overflow: 'hidden',
  },
  mapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mapWrap: {
    flex: 1,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.surfaceSubtle,
  },
  locationError: {
    fontFamily: fonts.regular,
    fontSize: 11,
    lineHeight: 15,
    color: colors.danger,
  },

  filterRow: { gap: 8 },
  filterChip: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  filterChipText: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 17, color: colors.muted },
  filterChipTextActive: { color: colors.onAccent },

  printerCard: {
    minHeight: 84,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  printerIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  printerCopy: { flex: 1, gap: 3 },
  printerName: { fontFamily: fonts.display, fontSize: 15, lineHeight: 20, color: colors.text },
  printerMeta: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 15, color: colors.muted },
  printerDistance: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.accent },

  navWrap: { position: 'absolute', left: 14, right: 14, bottom: 12 },
});
