import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { fonts } from '../lib/fonts';
import { colors, radius, touchTarget } from '../lib/theme';
import type { LocationMapProps } from './location-map.types';

/**
 * Web fallback. `react-native-maps` is a native module; on web we show the
 * known points as tappable map markers instead of a static mock map.
 */
export default function LocationMap({
  coordinate,
  markers,
  onMarkerPress,
}: LocationMapProps) {
  const points = markers?.length
    ? markers
    : [{ coordinate, title: 'Selected point' }];

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Map preview is available in the mobile app</Text>
      <Text style={styles.detail}>
        Center: {coordinate.latitude.toFixed(5)}, {coordinate.longitude.toFixed(5)}
      </Text>
      <View style={styles.markerList}>
        {points.map((point, index) => (
          <Pressable
            key={`${point.title}-${index}`}
            accessibilityRole={onMarkerPress ? 'button' : undefined}
            accessibilityLabel={onMarkerPress ? `Open ${point.title}` : undefined}
            disabled={!onMarkerPress}
            onPress={onMarkerPress ? () => onMarkerPress(index) : undefined}
            style={[styles.marker, onMarkerPress && styles.markerPressable]}
          >
            <Text style={styles.markerText} numberOfLines={1}>
              {point.title}
            </Text>
            <Text style={styles.markerCoordinate}>
              {point.coordinate.latitude.toFixed(4)}, {point.coordinate.longitude.toFixed(4)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: 6,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSubtle,
  },
  title: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, textAlign: 'center' },
  detail: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, color: colors.muted, textAlign: 'center' },
  markerList: { gap: 6 },
  marker: {
    minHeight: touchTarget,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  markerPressable: { backgroundColor: colors.surfaceSubtle },
  markerText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.text },
  markerCoordinate: { fontFamily: fonts.mono, fontSize: 10, color: colors.muted },
});
