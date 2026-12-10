/* eslint-disable react/no-unknown-property -- R3F uses three.js props on JSX elements */
import { Canvas } from '@react-three/fiber';
import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fonts } from '../../lib/fonts';
import { radius, spacing, type ForgePalette } from '../../lib/theme';
import { useTheme } from '../../lib/theme-context';
import { useThemedStyles } from '../../lib/themed-style-sheet';
import { useViewerControls } from './controls';
import { DEFAULT_DISTANCE, ViewerScene } from './Scene';
import type { ModelViewerProps } from './types';
import { useModel } from './useModel';
import { ViewerStatus } from './ViewerStatus';

/** Web export uses the DOM renderer, but keeps the exact same public props. */
export function ModelViewer({
  url,
  format,
  progress,
  buildVolume,
  color,
  onLoaded,
  onInteractionChange,
}: ModelViewerProps) {
  const { palette } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { status, model, error, retry } = useModel({ url, format, onLoaded });
  const { state: controls, handlers, reset, orbitBy, zoomBy } = useViewerControls(
    DEFAULT_DISTANCE,
    onInteractionChange,
  );
  const pointer = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  const webMouseHandlers = {
    onPointerDown: (event: { pointerType?: string; clientX: number; clientY: number }) => {
      if (event.pointerType === 'touch') return;
      pointer.current = { active: true, x: event.clientX, y: event.clientY };
      onInteractionChange?.(true);
    },
    onPointerMove: (event: { pointerType?: string; clientX: number; clientY: number }) => {
      if (event.pointerType === 'touch' || !pointer.current.active) return;
      const dx = event.clientX - pointer.current.x;
      const dy = event.clientY - pointer.current.y;
      pointer.current.x = event.clientX;
      pointer.current.y = event.clientY;
      orbitBy(dx, dy);
    },
    onPointerUp: () => {
      if (!pointer.current.active) return;
      pointer.current.active = false;
      onInteractionChange?.(false);
    },
    onPointerLeave: () => {
      if (!pointer.current.active) return;
      pointer.current.active = false;
      onInteractionChange?.(false);
    },
    onWheel: (event: { deltaY: number; preventDefault?: () => void }) => {
      event.preventDefault?.();
      zoomBy(event.deltaY);
    },
  };

  return (
    <View style={styles.container}>
      {status === 'ready' && model ? (
        <Canvas
          camera={{ position: [0, 0, DEFAULT_DISTANCE], fov: 45 }}
          gl={{ antialias: true, alpha: false }}
          onCreated={({ gl }) => {
            gl.localClippingEnabled = true;
          }}
          style={styles.canvas}
        >
          <color attach="background" args={[palette.bg]} />
          <ViewerScene
            model={model}
            progress={progress}
            buildVolume={buildVolume}
            color={color}
            controls={controls}
          />
        </Canvas>
      ) : null}

      {status === 'ready' && model ? (
        <>
          <View
            collapsable={false}
            style={styles.gestureLayer}
            {...handlers}
            {...(webMouseHandlers as Record<string, unknown>)}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset 3D view"
            hitSlop={8}
            onPress={reset}
            style={styles.resetButton}
          >
            <Text style={styles.resetLabel}>Reset view</Text>
          </Pressable>
        </>
      ) : null}

      <ViewerStatus status={status} error={error} onRetry={retry} />
    </View>
  );
}

const createStyles = (colors: ForgePalette) => StyleSheet.create({
  container: { flex: 1, minHeight: 360, backgroundColor: colors.bg, overflow: 'hidden' },
  canvas: { flex: 1 },
  gestureLayer: { position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0 },
  resetButton: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSubtle,
  },
  resetLabel: { fontFamily: fonts.semibold, fontSize: 11, color: colors.link },
});
