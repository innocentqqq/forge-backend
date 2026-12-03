import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { fonts } from '../lib/fonts';
import { colors, radius, touchTarget } from '../lib/theme';
import { Card, Label, MonoText } from './ui';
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
    <Card style={styles.container}>
      <Label style={styles.title}>Map preview is available in the mobile app</Label>
      <MonoText style={styles.detail}>
        Center: {coordinate.latitude.toFixed(5)}, {coordinate.longitude.toFixed(5)}
      </MonoText>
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
            <Text numberOfLines={1} style={styles.markerTitle}>{point.title}</Text>
            <MonoText style={styles.markerCoordinate}>
              {point.coordinate.latitude.toFixed(4)}, {point.coordinate.longitude.toFixed(4)}
            </MonoText>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: 8 },
  title: { textAlign: 'center' },
  detail: { fontSize: 11, lineHeight: 16, textAlign: 'center' },
  markerList: { gap: 6 },
  marker: {
    minHeight: touchTarget,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSubtle,
    justifyContent: 'center',
  },
  markerPressable: { backgroundColor: colors.surface },
  markerTitle: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.text },
  markerCoordinate: { fontSize: 10, lineHeight: 14 },
});
