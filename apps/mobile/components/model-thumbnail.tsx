import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { Icon, icons } from './icons';
import { api } from '../lib/api';
import {
  getCachedModelThumbnail,
  loadModelThumbnail,
} from '../lib/model-thumbnail';
import { resolveViewerSource } from '../lib/model-preview';
import type { ModelFormat } from '../lib/marketplace-types';
import { colors, radius } from '../lib/theme';
import { useTheme } from '../lib/theme-context';

interface ThumbnailState {
  key: string;
  uri: string | null;
  failed: boolean;
}

export function ModelThumbnail({
  modelId,
  format,
  viewUrl,
  size = 56,
}: {
  modelId: string;
  format: ModelFormat;
  viewUrl?: string;
  size?: number;
}) {
  const { mode } = useTheme();
  const cacheKey = `${modelId}:${mode}`;
  const cached = getCachedModelThumbnail(modelId, mode);
  const [state, setState] = useState<ThumbnailState | null>(null);

  useEffect(() => {
    if (cached) return;
    let active = true;

    (async () => {
      try {
        let targetUrl = viewUrl;
        if (!targetUrl) {
          const details = await api.getModel(modelId);
          targetUrl = details.viewUrl;
        }
        if (!active || !targetUrl) {
          if (active) setState({ key: cacheKey, uri: null, failed: true });
          return;
        }
        const source = resolveViewerSource({ viewUrl: targetUrl, format });
        const generated = await loadModelThumbnail(
          modelId,
          source.url,
          source.format,
          mode,
        );
        if (active) {
          setState({ key: cacheKey, uri: generated, failed: false });
        }
      } catch {
        if (active) setState({ key: cacheKey, uri: null, failed: true });
      }
    })();

    return () => {
      active = false;
    };
  }, [cached, cacheKey, modelId, format, viewUrl, mode]);

  const uri = cached ?? (state?.key === cacheKey ? state.uri : null);
  const failed = !cached && state?.key === cacheKey && state.failed;
  const loading = !uri && !failed;
  const boxStyle = { width: size, height: size };

  return (
    <View style={[styles.frame, boxStyle]}>
      {uri ? (
        <Image
          source={{ uri }}
          style={[styles.image, boxStyle]}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : loading ? (
        <ActivityIndicator size="small" color={colors.accent} />
      ) : (
        <Icon name={icons.box} size={22} color={colors.accent} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: {
    borderRadius: radius.sm,
  },
});
