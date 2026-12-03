import React, { useEffect, useMemo, useRef } from 'react';
import MapView, { Marker, type MapPressEvent } from 'react-native-maps';
import { colors, radius } from '../lib/theme';
import { useReducedMotion } from '../lib/use-reduced-motion';
import type { LocationMapMarker, LocationMapProps } from './location-map.types';
import { StyleSheet } from '../lib/themed-style-sheet';

const REGION_DELTA = 0.012;

export default function LocationMap({
  coordinate,
  onCoordinateChange,
  markerTone = 'public',
  markers,
  interactive = true,
  onMarkerPress,
}: LocationMapProps) {
  const reduceMotion = useReducedMotion();
  const mapRef = useRef<MapView | null>(null);
  const lastAnimated = useRef({ ...coordinate });

  // initialRegion is only read on mount; animate when "Use current location"
  // jumps the pin somewhere outside that first viewport.
  const initialRegion = useMemo(
    () => ({
      ...coordinate,
      latitudeDelta: REGION_DELTA,
      longitudeDelta: REGION_DELTA,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    const moved =
      Math.abs(coordinate.latitude - lastAnimated.current.latitude) > 0.00001 ||
      Math.abs(coordinate.longitude - lastAnimated.current.longitude) > 0.00001;
    if (!moved) return;

    lastAnimated.current = { ...coordinate };
    const region = {
      ...coordinate,
      latitudeDelta: REGION_DELTA,
      longitudeDelta: REGION_DELTA,
    };
    mapRef.current?.animateToRegion(region, reduceMotion ? 0 : 350);
  }, [coordinate, reduceMotion]);

  const select = (event: MapPressEvent) => {
    if (!interactive) return;
    const { latitude, longitude } = event.nativeEvent.coordinate;
    onCoordinateChange({ latitude, longitude });
  };

  const points: LocationMapMarker[] = markers?.length
    ? markers
    : [{ coordinate, title: 'Selected point', tone: markerTone }];

  const tint = (tone: LocationMapMarker['tone']) =>
    tone === 'private' ? colors.danger : colors.accent;

  return (
    <MapView
      ref={mapRef}
      style={styles.map}
      initialRegion={initialRegion}
      onPress={select}
      showsUserLocation
      showsMyLocationButton={interactive}
      scrollEnabled
      zoomEnabled
    >
      {points.map((point, index) => (
        <Marker
          key={`${point.title}-${index}`}
          coordinate={point.coordinate}
          title={point.title}
          pinColor={tint(point.tone ?? markerTone)}
          draggable={interactive && !markers?.length && index === 0}
          onPress={onMarkerPress ? () => onMarkerPress(index) : undefined}
          onDragEnd={(event) => {
            if (!interactive || markers?.length) return;
            const { latitude, longitude } = event.nativeEvent.coordinate;
            onCoordinateChange({ latitude, longitude });
          }}
        />
      ))}
    </MapView>
  );
}

const styles = StyleSheet.create({
  map: {
    flex: 1,
    width: '100%',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
});
