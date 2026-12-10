/* eslint-disable react/no-unknown-property -- R3F uses three.js props on JSX elements */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  EdgesGeometry,
  MathUtils,
  MeshStandardMaterial,
  Plane,
  Vector3,
} from 'three';
import { useTheme } from '../../lib/theme-context';
import { useReducedMotion } from '../../lib/use-reduced-motion';
import type { ControlState } from './controls';
import type { BoundingBox, LoadedModel } from './types';

const VIEW_SIZE = 3.4;
const DEFAULT_DISTANCE = 8;

const CAMERA_TARGET = new Vector3();
const CAMERA_OFFSET = new Vector3();

export interface SceneProps {
  model: LoadedModel;
  progress?: number;
  buildVolume?: BoundingBox;
  color?: string;
  controls: RefObject<ControlState>;
}

/** The 3D contents of the canvas — shared by the native and web wrappers. */
export function ViewerScene({ model, progress, buildVolume, color, controls }: SceneProps) {
  const { palette } = useTheme();
  const reduceMotion = useReducedMotion();
  const cutHeight = useRef<number | null>(null);
  const clipPlaneRef = useRef<Plane | null>(null);

  const { geometry, boundingBox } = model;
  const center = useMemo(() => geometry.boundingBox?.getCenter(new Vector3()) ?? new Vector3(), [geometry]);
  const longestSide = Math.max(boundingBox.x, boundingBox.y, boundingBox.z, 1);
  const scale = VIEW_SIZE / longestSide;
  // STL's Z axis becomes world Y, so "height" is the Z dimension of the box.
  const modelHeight = boundingBox.z * scale;

  const isComplete = progress !== undefined && progress >= 100;
  // A finished print no longer needs the bed overlay or the build-layer line.
  const visibleBuildVolume = buildVolume && !isComplete ? buildVolume : undefined;

  const exceedsBed = buildVolume
    ? boundingBox.x > buildVolume.x || boundingBox.y > buildVolume.y || boundingBox.z > buildVolume.z
    : false;

  const activeColor = color || palette.accent;

  // Materials are created once per viewer instance and updated reactively on theme or color changes.
  const [sceneAssets] = useState(() => {
    const plane = new Plane(new Vector3(0, -1, 0), 0);
    const makeMaterial = (clipped: boolean, warn: boolean) =>
      new MeshStandardMaterial({
        color: warn ? palette.danger : activeColor,
        side: DoubleSide,
        metalness: 0.1,
        roughness: 0.6,
        clippingPlanes: clipped ? [plane] : [],
      });
    return {
      plane,
      plain: makeMaterial(false, false),
      warning: makeMaterial(false, true),
      clipped: makeMaterial(true, false),
      clippedWarning: makeMaterial(true, true),
    };
  });

  useEffect(() => {
    clipPlaneRef.current = sceneAssets.plane;
  }, [sceneAssets]);

  useEffect(() => {
    sceneAssets.plain.color.set(activeColor);
    sceneAssets.clipped.color.set(activeColor);
    sceneAssets.warning.color.set(palette.danger);
    sceneAssets.clippedWarning.color.set(palette.danger);
  }, [activeColor, palette.danger, sceneAssets]);
  const modelMaterial =
    progress === undefined || isComplete
      ? exceedsBed
        ? sceneAssets.warning
        : sceneAssets.plain
      : exceedsBed
        ? sceneAssets.clippedWarning
        : sceneAssets.clipped;

  const linePositions = useMemo(() => new Float32Array(12), []);
  const lineGeometry = useMemo(() => {
    const line = new BufferGeometry();
    line.setAttribute('position', new BufferAttribute(linePositions, 3));
    return line;
  }, [linePositions]);

  const bedGeometry = useMemo(
    () =>
      visibleBuildVolume
        ? new BoxGeometry(
            visibleBuildVolume.x * scale,
            visibleBuildVolume.z * scale,
            visibleBuildVolume.y * scale,
          )
        : null,
    [visibleBuildVolume, scale],
  );
  const bedEdges = useMemo(() => (bedGeometry ? new EdgesGeometry(bedGeometry) : null), [bedGeometry]);

  useEffect(() => {
    cutHeight.current = null;
  }, [geometry]);

  useEffect(
    () => () => {
      sceneAssets.plain.dispose();
      sceneAssets.warning.dispose();
      sceneAssets.clipped.dispose();
      sceneAssets.clippedWarning.dispose();
      lineGeometry.dispose();
      bedGeometry?.dispose();
      bedEdges?.dispose();
    },
    [bedEdges, bedGeometry, lineGeometry, sceneAssets],
  );

  useFrame(({ camera }, delta) => {
    const { azimuth, polar, distance, target } = controls.current;
    CAMERA_TARGET.set(target.x, target.y, target.z);
    CAMERA_OFFSET.copy(camera.position).sub(CAMERA_TARGET);
    const radius = reduceMotion
      ? distance
      : MathUtils.damp(CAMERA_OFFSET.length(), distance, 8, delta);
    camera.position.set(
      target.x + radius * Math.sin(polar) * Math.sin(azimuth),
      target.y + radius * Math.cos(polar),
      target.z + radius * Math.sin(polar) * Math.cos(azimuth),
    );
    camera.lookAt(CAMERA_TARGET);

    if (progress === undefined) return;
    const cutTarget = -modelHeight / 2 + (MathUtils.clamp(progress, 0, 100) / 100) * modelHeight;
    cutHeight.current =
      cutHeight.current === null || reduceMotion
        ? cutTarget
        : MathUtils.damp(cutHeight.current, cutTarget, 6, delta);
    if (clipPlaneRef.current) {
      clipPlaneRef.current.constant = cutHeight.current;
    }
    if (isComplete) return;

    const halfWidth = (boundingBox.x * scale) / 2;
    const halfDepth = (boundingBox.y * scale) / 2;
    const y = cutHeight.current;
    linePositions.set([
      -halfWidth, y, -halfDepth,
      halfWidth, y, -halfDepth,
      halfWidth, y, halfDepth,
      -halfWidth, y, halfDepth,
    ]);
    lineGeometry.getAttribute('position').needsUpdate = true;
    lineGeometry.computeBoundingSphere();
  });

  const bedHeight = visibleBuildVolume ? visibleBuildVolume.z * scale : 0;
  const bedOffsetY = visibleBuildVolume ? (bedHeight - modelHeight) / 2 : 0;

  return (
    <>
      <ambientLight intensity={0.85} />
      <hemisphereLight args={[palette.bg, palette.queued, 0.6]} />
      <directionalLight position={[4, 8, 6]} intensity={1.1} />
      <directionalLight position={[-6, -2, -4]} intensity={0.35} />

      <group rotation={[-Math.PI / 2, 0, 0]}>
        <mesh
          geometry={geometry}
          material={modelMaterial}
          position={[-center.x * scale, -center.y * scale, -center.z * scale]}
          scale={scale}
        />
      </group>

      {bedGeometry && bedEdges ? (
        <group position={[0, bedOffsetY, 0]}>
          <mesh geometry={bedGeometry}>
            <meshBasicMaterial
              color={exceedsBed ? palette.danger : palette.link}
              transparent
              opacity={0.06}
              depthWrite={false}
              side={DoubleSide}
            />
          </mesh>
          <lineSegments geometry={bedEdges}>
            <lineBasicMaterial color={exceedsBed ? palette.danger : palette.link} transparent opacity={0.65} />
          </lineSegments>
        </group>
      ) : null}

      {progress === undefined || isComplete ? null : (
        <lineLoop geometry={lineGeometry}>
          <lineBasicMaterial color={palette.link} transparent opacity={0.85} depthTest={false} />
        </lineLoop>
      )}
    </>
  );
}

export { DEFAULT_DISTANCE };
