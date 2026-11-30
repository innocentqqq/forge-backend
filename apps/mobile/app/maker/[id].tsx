import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { StyleSheet } from '../../lib/themed-style-sheet';
import {
  AppHeader,
  Badge,
  BottomNavigation,
  Button,
  Card,
  EmptyView,
  ErrorView,
  ForgeAvatar,
  LoadingView,
  MonoText,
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
import { colors, radius } from '../../lib/theme';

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
      <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={2}>{label}</Text>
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
            <ForgeAvatar initials={initials} size={64} />
          )}
          <View style={styles.identityCopy}>
            <Text style={styles.name} numberOfLines={2}>{provider.displayName}</Text>
            <View style={styles.identityMeta}>
              {provider.isVerified === true ? <Badge label="Verified" tone="success" /> : null}
              {provider.isVerified === false ? <Badge label="Not verified" /> : null}
              {typeLabel ? (
                <Text style={styles.type} numberOfLines={2}>{typeLabel}</Text>
              ) : null}
            </View>
            <View style={styles.ratingRow}>
              {ratingValue !== null ? (
                <Stars rating={ratingValue} />
              ) : (
                <Icon name={icons.starOutline} size={15} color={colors.muted} />
              )}
              <Text style={styles.ratingText} numberOfLines={1}>
                {ratingValue !== null
                  ? `${ratingValue.toFixed(1)} · ${provider.reviewCount ?? 0} reviews`
                  : 'No ratings yet'}
              </Text>
            </View>
          </View>
        </Card>

        <Card style={styles.factsCard}>
          <InfoRow icon={icons.pin}>
            <Text style={styles.infoLabel}>DISTANCE</Text>
            <Text style={styles.infoValue}>{formatDistanceAway(provider.distanceKm)}</Text>
          </InfoRow>
          <InfoRow icon={icons.check}>
            <Text style={styles.infoLabel}>AVAILABILITY</Text>
            {availabilityLabel ? (
              <StatusPill label={availabilityLabel} tone="done" />
            ) : (
              <Text style={styles.infoValue}>Availability unavailable</Text>
            )}
          </InfoRow>
          <InfoRow icon={icons.clock}>
            <Text style={styles.infoLabel}>ESTIMATED TURNAROUND</Text>
            <Text style={styles.infoValue}>{etaLabel}</Text>
          </InfoRow>
          {provider.estimate !== null ? (
            <InfoRow icon={icons.card}>
              <Text style={styles.infoLabel}>STARTING PRICE</Text>
              <Text style={styles.infoValue}>{formatMoney(provider.estimate)}</Text>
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
          <Text style={styles.prototypeNote}>
            Ratings and completed jobs use sample or on-device data until the API exposes provider stats.
          </Text>
        </Card>

        <Card>
          <SpecLabel>ABOUT</SpecLabel>
          <Text style={styles.body}>
            {provider.description ?? 'This maker has not added a description yet.'}
          </Text>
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
            <Text style={styles.muted}>Material list unavailable</Text>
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
                  <Text style={styles.axisLabel}>{axis.label} · {axis.key}</Text>
                  <Text style={styles.axisValue}>{volume[axis.key]}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.muted}>Build volume unavailable</Text>
          )}
        </Card>

        <Card>
          <View style={styles.sectionHead}>
            <Icon name={icons.shield} size={17} color={colors.accent} />
            <SpecLabel>PICKUP DETAILS</SpecLabel>
          </View>
          <Text style={styles.body}>
            {provider.pickupArea ?? 'Pickup details are not available yet.'}
          </Text>
          {provider.type === 'INDIVIDUAL' ? (
            <Text style={styles.privacy}>
              Exact address is shared only after the maker accepts your print request.
            </Text>
          ) : null}
        </Card>

        {provider.reviews.length > 0 ? (
          <Card>
            <SpecLabel>RECENT REVIEWS</SpecLabel>
            {provider.reviews.slice(0, 3).map((review) => (
              <View key={review.id} style={styles.review}>
                <View style={styles.reviewHead}>
                  <Text style={styles.reviewAuthor}>{review.author}</Text>
                  <Stars rating={review.rating} />
                </View>
                <Text style={styles.reviewBody}>{review.body}</Text>
              </View>
            ))}
            <Text style={styles.prototypeNote}>
              Sample reviews are shown in mock mode; your saved ratings are included here.
            </Text>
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
        <Text style={styles.actionNote}>
          Upload a model, review this provider’s final price, then place the order directly.
        </Text>

        <View style={{ height: 92 }} />
      </ScrollView>

      <View style={styles.navWrap}>
        <BottomNavigation
          active="nearby"
          onPress={(key) => router.navigate(CUSTOMER_ROUTES[key] as never)}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8, gap: 14 },
  identityCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  photo: { width: 64, height: 64, borderRadius: radius.pill, backgroundColor: colors.surfaceSubtle },
  identityCopy: { flex: 1, gap: 6 },
  name: { fontFamily: fonts.displayBold, fontSize: 22, lineHeight: 27, color: colors.text },
  identityMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  type: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, color: colors.muted },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 20 },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  ratingText: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 16, color: colors.text, ...tabularFigures },

  factsCard: { gap: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  infoCopy: { flex: 1, gap: 3 },
  infoLabel: { fontFamily: fonts.mono, fontSize: 10, lineHeight: 14, letterSpacing: 0.6, color: colors.muted },
  infoValue: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19, color: colors.text },

  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.text },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
  prototypeNote: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 15, color: colors.muted },
  privacy: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.link },
  actionNote: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 15, color: colors.muted, textAlign: 'center' },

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
  statValue: { fontFamily: fonts.monoBold, fontSize: 16, lineHeight: 21, color: colors.text, ...tabularFigures },
  statLabel: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 15, color: colors.muted },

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
  axisLabel: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 15, color: colors.muted },
  axisValue: { fontFamily: fonts.monoBold, fontSize: 18, lineHeight: 23, color: colors.accent, ...tabularFigures },

  review: { gap: 4 },
  reviewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  reviewAuthor: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.text },
  reviewBody: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.muted },

  navWrap: { position: 'absolute', left: 20, right: 20, bottom: 12 },
});
