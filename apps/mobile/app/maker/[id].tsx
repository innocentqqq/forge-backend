import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from '../../lib/themed-style-sheet';
import {
  AppHeader,
  Badge,
  Body,
  BottomNavigation,
  Button,
  Card,
  Caption,
  EmptyView,
  ErrorView,
  ForgeAvatar,
  Label,
  LoadingView,
  MonoText,
  PageTitle,
  Screen,
  SpecLabel,
  StatusPill,
  tabularFigures,
  type BottomNavKey,
} from '../../components/ui';
import { Icon, icons, type IconName } from '../../components/icons';
import { api } from '../../lib/api';
import { formatAvailability, formatDistanceAway, formatMoney } from '../../lib/format';
import { listProviderRatings, mergeProviderRatings } from '../../lib/provider-ratings';
import { fonts } from '../../lib/fonts';
import type { PublicProviderSummary } from '../../lib/marketplace-types';
import { PRINT_COMPLETE_STATUSES } from '../../lib/order-status';
import { colors, layout, radius } from '../../lib/theme';

const CUSTOMER_ROUTES: Record<BottomNavKey, string> = {
  discover: '/',
  nearby: '/nearby',
  upload: '/upload',
  orders: '/orders',
  profile: '/profile',
};

const AXES = [
  { key: 'x', label: 'Width · X' },
  { key: 'y', label: 'Depth · Y' },
  { key: 'z', label: 'Height · Z' },
] as const;

function numericParam(value: string | string[] | undefined): number | null {
  const text = Array.isArray(value) ? value[0] : value;
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function Stars({ rating }: { rating: number }) {
  const filled = Math.round(rating);
  return (
    <View
      accessible
      accessibilityLabel={`${rating.toFixed(1)} out of 5 stars`}
      style={styles.stars}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Icon
          key={star}
          name={star <= filled ? icons.star : icons.starOutline}
          size={15}
          color={colors.accent}
        />
      ))}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <MonoText style={styles.statValue}>{value}</MonoText>
      <Caption>{label}</Caption>
    </View>
  );
}

function InfoRow({ icon, children }: { icon: IconName; children: React.ReactNode }) {
  return (
    <View style={styles.infoRow}>
      <Icon name={icon} size={17} color={colors.accent} />
      <View style={styles.infoCopy}>{children}</View>
    </View>
  );
}

export default function PublicMakerProfileScreen() {
  const { id, lat, lng, distanceKm } = useLocalSearchParams<{
    id: string;
    lat?: string;
    lng?: string;
    distanceKm?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [provider, setProvider] = useState<PublicProviderSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const latValue = numericParam(lat);
  const lngValue = numericParam(lng);
  const routeDistance = numericParam(distanceKm);

  const load = useCallback(async () => {
    if (!id) {
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const origin =
        latValue !== null && lngValue !== null
          ? { lat: latValue, lng: lngValue }
          : undefined;
      const [base, localReviews, orders] = await Promise.all([
        api.getPublicProvider(id, origin, routeDistance),
        listProviderRatings(id),
        api.getOrders().then((result) => result.orders).catch(() => null),
      ]);
      let summary = mergeProviderRatings(base, localReviews);

      // The API contract has no public stats endpoint, so fall back to this
      // device's completed orders before showing an empty completed-jobs stat.
      if (summary.completedJobs === null) {
        if (orders) {
          summary = {
            ...summary,
            completedJobs: orders.filter(
              (order) =>
                order.printer_id === id && PRINT_COMPLETE_STATUSES.includes(order.status),
            ).length,
          };
        } else if (localReviews.length > 0) {
          summary = { ...summary, completedJobs: localReviews.length };
        }
      }

      setProvider(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this maker profile');
    } finally {
      setLoading(false);
    }
  }, [id, latValue, lngValue, routeDistance]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading) {
    return (
      <Screen>
        <AppHeader back section="providers" />
        <LoadingView label="Loading maker profile…" />
      </Screen>
    );
  }

  if (!id || !provider) {
    return (
      <Screen>
        <AppHeader back section="providers" />
        {error ? (
          <ErrorView message={error} onRetry={() => void load()} />
        ) : (
          <EmptyView
            title="Maker profile unavailable"
            message="This printer no longer has a public maker profile. Browse nearby printers to find another maker."
            action={<Button title="Back to nearby" onPress={() => router.navigate('/nearby' as never)} />}
          />
        )}
      </Screen>
    );
  }

  const initials = provider.displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
  const volume = provider.buildVolume;
  const hasRating = typeof provider.rating === 'number' && Number.isFinite(provider.rating);
  const ratingValue = hasRating ? provider.rating : null;
  const typeLabel =
    provider.type === 'INDIVIDUAL'
      ? 'Individual maker'
      : provider.type === 'LAB'
        ? 'Lab / makerspace'
        : null;
  const availabilityLabel = formatAvailability(provider.availability);
  const etaLabel =
    typeof provider.etaHours === 'number' && Number.isFinite(provider.etaHours)
      ? `${provider.etaHours.toFixed(1)} h`
      : '—';

  return (
    <Screen>
      <AppHeader back section="providers" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card style={styles.identityCard}>
          {provider.photoUrl ? (
            <Image source={{ uri: provider.photoUrl }} style={styles.photo} resizeMode="cover" />
          ) : (
            <ForgeAvatar initials={initials} />
          )}
          <View style={styles.identityCopy}>
            <PageTitle>{provider.displayName}</PageTitle>
            <View style={styles.identityMeta}>
              {provider.isVerified === true ? <Badge label="Verified" tone="success" /> : null}
              {provider.isVerified === false ? <Badge label="Not verified" /> : null}
              {typeLabel ? <Caption>{typeLabel}</Caption> : null}
            </View>
            <View style={styles.ratingRow}>
              {ratingValue !== null ? (
                <Stars rating={ratingValue} />
              ) : (
                <Icon name={icons.starOutline} size={15} color={colors.muted} />
              )}
              <MonoText style={styles.ratingText}>
                {ratingValue !== null
                  ? `${ratingValue.toFixed(1)} · ${provider.reviewCount ?? 0} reviews`
                  : 'No ratings yet'}
              </MonoText>
            </View>
          </View>
        </Card>

        <Card style={styles.factsCard}>
          <InfoRow icon={icons.pin}>
            <SpecLabel>DISTANCE</SpecLabel>
            <MonoText>{formatDistanceAway(provider.distanceKm)}</MonoText>
          </InfoRow>
          <InfoRow icon={icons.check}>
            <SpecLabel>AVAILABILITY</SpecLabel>
            {availabilityLabel ? (
              <StatusPill label={availabilityLabel} tone="done" />
            ) : (
              <MonoText>Availability unavailable</MonoText>
            )}
          </InfoRow>
          <InfoRow icon={icons.clock}>
            <SpecLabel>ESTIMATED TURNAROUND</SpecLabel>
            <MonoText>{etaLabel}</MonoText>
          </InfoRow>
          {provider.estimate !== null ? (
            <InfoRow icon={icons.card}>
              <SpecLabel>STARTING PRICE</SpecLabel>
              <MonoText>{formatMoney(provider.estimate)}</MonoText>
            </InfoRow>
          ) : null}
        </Card>

        <Card>
          <SpecLabel>AT A GLANCE</SpecLabel>
          <View style={styles.statGrid}>
            <Stat label="Rating" value={ratingValue !== null ? ratingValue.toFixed(1) : '—'} />
            <Stat
              label="Reviews"
              value={
                provider.reviewCount !== null
                  ? String(provider.reviewCount)
                  : provider.reviews.length > 0
                    ? String(provider.reviews.length)
                    : '—'
              }
            />
            <Stat
              label="Completed jobs"
              value={provider.completedJobs !== null ? String(provider.completedJobs) : '—'}
            />
            <Stat
              label="Build volume"
              value={volume ? `${volume.x}×${volume.y}×${volume.z}` : '—'}
            />
          </View>
          <Caption>
            Ratings and completed jobs use sample or on-device data until the API exposes provider
            stats.
          </Caption>
        </Card>

        <Card>
          <SpecLabel>ABOUT</SpecLabel>
          <Body>{provider.description ?? 'This maker has not added a description yet.'}</Body>
        </Card>

        <Card>
          <SpecLabel>MATERIALS</SpecLabel>
          {provider.materials.length > 0 ? (
            <View style={styles.chips}>
              {provider.materials.map((material) => (
                <Badge key={material} label={material} tone="info" />
              ))}
            </View>
          ) : (
            <Caption>Material list unavailable</Caption>
          )}
        </Card>

        <Card>
          <View style={styles.sectionHead}>
            <SpecLabel>BUILD VOLUME</SpecLabel>
            <MonoText>MM</MonoText>
          </View>
          {volume ? (
            <View style={styles.axisRow}>
              {AXES.map((axis) => (
                <View key={axis.key} style={styles.axis}>
                  <Caption>{axis.label}</Caption>
                  <MonoText style={styles.axisValue}>{volume[axis.key]}</MonoText>
                </View>
              ))}
            </View>
          ) : (
            <Caption>Build volume unavailable</Caption>
          )}
        </Card>

        <Card>
          <View style={styles.sectionHead}>
            <Icon name={icons.shield} size={17} color={colors.accent} />
            <SpecLabel>PICKUP DETAILS</SpecLabel>
          </View>
          <Body>{provider.pickupArea ?? 'Pickup details are not available yet.'}</Body>
          {provider.type === 'INDIVIDUAL' ? (
            <Caption style={styles.privacy}>
              Exact address is shared only after the maker accepts your print request.
            </Caption>
          ) : null}
        </Card>

        {provider.reviews.length > 0 ? (
          <Card>
            <SpecLabel>RECENT REVIEWS</SpecLabel>
            {provider.reviews.slice(0, 3).map((review) => (
              <View key={review.id} style={styles.review}>
                <View style={styles.reviewHead}>
                  <Label>{review.author}</Label>
                  <Stars rating={review.rating} />
                </View>
                <Caption>{review.body}</Caption>
              </View>
            ))}
            <Caption>
              Verified ratings from completed Forge print orders.
            </Caption>
          </Card>
        ) : null}

        <Button
          title="Upload model & place order"
          onPress={() =>
            router.push({
              pathname: '/printer/[id]',
              params: {
                id: provider.id,
                providerName: provider.displayName,
                providerEstimate: provider.estimate === null ? '' : String(provider.estimate),
                distanceKm: provider.distanceKm === null ? '' : String(provider.distanceKm),
              },
            } as never)
          }
        />
        <Caption style={styles.actionNote}>
          Upload a model, review an estimated price, then place the order directly.
        </Caption>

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
  content: { paddingHorizontal: layout.gutter, paddingTop: 16, paddingBottom: 96, gap: 14 },
  identityCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  photo: { width: 52, height: 52, borderRadius: radius.pill, backgroundColor: colors.surfaceSubtle },
  identityCopy: { flex: 1, gap: 6 },
  identityMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 20 },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  ratingText: { fontSize: 12, lineHeight: 16, ...tabularFigures },

  factsCard: { gap: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  infoCopy: { flex: 1, gap: 3 },

  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  privacy: { color: colors.link },
  actionNote: { textAlign: 'center' },

  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: {
    width: '47%',
    minHeight: 62,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceSubtle,
    padding: 10,
    gap: 4,
    justifyContent: 'center',
  },
  statValue: { fontFamily: fonts.monoBold, fontSize: 18, lineHeight: 23, ...tabularFigures },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  axisRow: { flexDirection: 'row', gap: 10 },
  axis: {
    flex: 1,
    borderRadius: radius.sm,
    backgroundColor: colors.accentSoft,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 4,
  },
  axisValue: {
    fontFamily: fonts.monoBold,
    fontSize: 18,
    lineHeight: 23,
    color: colors.accent,
    ...tabularFigures,
  },

  review: { gap: 4 },
  reviewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },

  navWrap: { position: 'absolute', left: 14, right: 14, bottom: 12 },
});
