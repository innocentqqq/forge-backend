import { loadModel } from '../components/ModelViewer/model-loader';
import type { ModelFormat } from './marketplace-types';
import { renderPositionsToThumbnailDataUri } from './thumbnail-rasterizer';
import type { ThemeMode } from './theme';

const thumbnailCache = new Map<string, string>();
const inFlight = new Map<string, Promise<string>>();

export function getCachedModelThumbnail(
  modelId: string,
  mode: ThemeMode,
): string | undefined {
  return thumbnailCache.get(`${modelId}:${mode}`);
}

/**
 * Downloads (or decodes) a model and renders a cached 3D isometric PNG thumbnail.
 */
export async function loadModelThumbnail(
  modelId: string,
  url: string,
  format: ModelFormat,
  mode: ThemeMode,
): Promise<string> {
  const cacheKey = `${modelId}:${mode}`;
  const cached = thumbnailCache.get(cacheKey);
  if (cached) return cached;

  const existing = inFlight.get(cacheKey);
  if (existing) return existing;

  const task = (async () => {
    const loaded = await loadModel(url, format);
    try {
      const pos = loaded.geometry.getAttribute('position');
      const idx = loaded.geometry.getIndex();
      const dataUri = renderPositionsToThumbnailDataUri(
        pos.array,
        idx ? idx.array : null,
        mode,
      );
      thumbnailCache.set(cacheKey, dataUri);
      return dataUri;
    } finally {
      loaded.geometry.dispose();
    }
  })().finally(() => {
    inFlight.delete(cacheKey);
  });

  inFlight.set(cacheKey, task);
  return task;
}
