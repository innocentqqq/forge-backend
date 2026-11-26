export interface LocationCoordinate {
  latitude: number;
  longitude: number;
}

export interface LocationMapMarker {
  coordinate: LocationCoordinate;
  title: string;
  /** Private points use a warning colour so they are not mistaken for public ones. */
  tone?: 'public' | 'private';
}

export interface LocationMapProps {
  coordinate: LocationCoordinate;
  onCoordinateChange: (coordinate: LocationCoordinate) => void;
  /** Private points use a warning colour so they are not mistaken for public ones. */
  markerTone?: 'public' | 'private';
  /** When provided, these points replace the single draggable pin. */
  markers?: LocationMapMarker[];
  /** Disables editing gestures for browse-only maps. Defaults to true. */
  interactive?: boolean;
  onMarkerPress?: (index: number) => void;
}
