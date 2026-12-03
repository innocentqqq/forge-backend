import * as Location from 'expo-location';
import React, { useState } from 'react';
import { Modal, Platform, Pressable, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { colors, radius, touchTarget } from '../lib/theme';
import { useReducedMotion } from '../lib/use-reduced-motion';
import { Icon, icons } from './icons';
import LocationMap from './location-map';
import type { LocationCoordinate } from './location-map.types';
import { Banner, Button, CardTitle, Caption, Label, MonoText } from './ui';

const DEFAULT_POINT: LocationCoordinate = { latitude: 13.8708, longitude: 100.6053 };

export function formatCoordinate(value: number): string {
  return value.toFixed(5);
}

export function parseCoordinate(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** A tap-to-open map picker used by provider setup and later profile edits. */
export function LocationPicker({
  latitude,
  longitude,
  title = 'Choose on map',
  hint = 'Drag the pin or tap the map to set the pickup point.',
  markerTone = 'public',
  onSelect,
}: {
  latitude: number | null;
  longitude: number | null;
  title?: string;
  hint?: string;
  markerTone?: 'public' | 'private';
  onSelect: (coordinate: LocationCoordinate) => void;
}) {
  const reduceMotion = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const [coordinate, setCoordinate] = useState<LocationCoordinate>(DEFAULT_POINT);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  const hasPoint = latitude !== null && longitude !== null;
  const summary = hasPoint
    ? `${formatCoordinate(latitude)}, ${formatCoordinate(longitude)}`
    : 'No point selected yet';

  const open = () => {
    setCoordinate(
      hasPoint
        ? { latitude: latitude as number, longitude: longitude as number }
        : DEFAULT_POINT,
    );
    setError('');
    setVisible(true);
  };

  const locateMe = async () => {
    setLocating(true);
    setError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setError('Allow location access to use your current position, or drag the pin instead.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCoordinate({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
    } catch {
      setError('Could not get your location. You can still drag the pin to the right spot.');
    } finally {
      setLocating(false);
    }
  };

  const confirm = () => {
    onSelect(coordinate);
    setVisible(false);
  };

  return (
    <>
      <Pressable
        style={styles.launcher}
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${summary}`}
        accessibilityHint={hint}
      >
        <View style={styles.iconWell}>
          <Icon name={icons.locate} size={20} color={colors.link} />
        </View>
        <View style={styles.flex}>
          <Label>{title}</Label>
          {hasPoint ? (
            <MonoText style={styles.launcherSummary}>{summary}</MonoText>
          ) : (
            <Caption style={styles.launcherSummary}>{summary}</Caption>
          )}
          <Caption>{hint}</Caption>
        </View>
        <Icon name={icons.chevronRight} size={18} color={colors.muted} />
      </Pressable>

      <Modal
        visible={visible}
        animationType={reduceMotion ? 'none' : 'slide'}
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'overFullScreen'}
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.modal}>
          <View style={styles.modalHeader}>
            <Button title="Cancel" variant="ghost" onPress={() => setVisible(false)} />
            <CardTitle style={styles.modalTitle}>{title}</CardTitle>
            <Button title="Done" onPress={confirm} />
          </View>

          <View style={styles.mapWrap}>
            <LocationMap
              coordinate={coordinate}
              onCoordinateChange={setCoordinate}
              markerTone={markerTone}
            />
          </View>

          <View style={styles.modalFooter}>
            <View style={styles.coordinateBox}>
              <Caption>Selected point</Caption>
              <MonoText style={styles.coordinateValue}>
                {formatCoordinate(coordinate.latitude)}, {formatCoordinate(coordinate.longitude)}
              </MonoText>
            </View>
            {error ? <Banner message={error} /> : null}
            <Button
              title="Use my current location"
              variant="secondary"
              onPress={() => void locateMe()}
              loading={locating}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  launcher: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: touchTarget,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  iconWell: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceSubtle,
  },
  launcherSummary: { color: colors.link, marginTop: 2 },
  modal: { flex: 1, backgroundColor: colors.bg },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: { flex: 1, textAlign: 'center' },
  mapWrap: { flex: 1, margin: 12, borderRadius: radius.md, overflow: 'hidden' },
  modalFooter: {
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 24,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  coordinateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  coordinateValue: { fontSize: 13 },
});
