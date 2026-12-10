import crypto from 'node:crypto';
import type {
  GenerateModelInput,
  GenerateModelResult,
  ModelFormat,
  ModelMetadata,
} from '@forge/types';
import { env } from '../../config/env';
import { supabaseAdmin } from '../../config/supabase';
import { AppError } from '../../middleware/error';
import { generateAiStlModel } from './ai';
import { parseModel } from './parser';

const MAX_FILE_BYTES = 52_428_800; // 50 MB

export interface ModelDetails extends ModelMetadata {
  viewUrl: string;
}

interface ModelRow {
  id: string;
  user_id: string | null;
  owner: string | null;
  file_name: string;
  format: string;
  size_bytes: number | string;
  storage_path: string;
  triangle_count: number | string;
  bounding_box: { x: number; y: number; z: number };
  volume_cm3: number | string;
  units: string | null;
  is_watertight: boolean;
  created_at: string;
}

function toModelMetadata(row: ModelRow): ModelMetadata {
  return {
    id: row.id,
    fileName: row.file_name,
    format: row.format as ModelFormat,
    sizeBytes: Number(row.size_bytes),
    storagePath: row.storage_path,
    triangleCount: Number(row.triangle_count),
    boundingBox: row.bounding_box,
    volumeCm3: Number(row.volume_cm3),
    units: 'mm',
    isWatertight: Boolean(row.is_watertight),
    createdAt: row.created_at,
  };
}

export function extractFormat(fileNameOrPath: string): ModelFormat {
  const ext = fileNameOrPath.split('.').pop()?.toLowerCase();
  if (ext === 'stl' || ext === 'obj') {
    return ext;
  }
  if (ext === '3mf') {
    throw new AppError(
      400,
      'UNSUPPORTED_FORMAT',
      '3MF files are not supported yet. Please export as STL or OBJ.',
    );
  }
  throw new AppError(400, 'INVALID_FORMAT', 'Only .stl and .obj files are supported');
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function assertOwnedStoragePath(userId: string, storagePath: string): void {
  const normalized = storagePath.trim();
  if (
    !normalized.startsWith(`${userId}/`) ||
    normalized.includes('..') ||
    normalized.includes('\\')
  ) {
    throw new AppError(403, 'FORBIDDEN', 'Storage path does not belong to the authenticated user');
  }
}

async function isProviderForModelOrder(userId: string, modelId: string): Promise<boolean> {
  const { data: provider } = await supabaseAdmin
    .from('providers')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();
  if (!provider?.id) return false;

  const { data: printers } = await supabaseAdmin
    .from('printers')
    .select('id')
    .eq('provider_id', provider.id as string);
  const printerIds = (printers ?? []).map((p) => p.id as string);
  if (printerIds.length === 0) return false;

  const { data: order } = await supabaseAdmin
    .from('orders')
    .select('id')
    .eq('model_id', modelId)
    .in('printer_id', printerIds)
    .limit(1)
    .maybeSingle();
  return Boolean(order?.id);
}

export async function createUploadUrl(
  userId: string,
  fileName: string,
  sizeBytes: number,
): Promise<{ path: string; signedUrl: string }> {
  extractFormat(fileName);
  if (sizeBytes <= 0 || sizeBytes > MAX_FILE_BYTES) {
    throw new AppError(400, 'INVALID_FILE_SIZE', 'File size must be between 1 byte and 50 MB');
  }

  const cleanName = sanitizeFileName(fileName);
  const storagePath = `${userId}/${crypto.randomUUID()}-${cleanName}`;

  const { data, error } = await supabaseAdmin.storage
    .from('models')
    .createSignedUploadUrl(storagePath);

  if (error || !data) {
    throw new AppError(
      500,
      'UPLOAD_URL_ERROR',
      error?.message ?? 'Could not create signed upload URL',
    );
  }

  return {
    path: storagePath,
    signedUrl: data.signedUrl,
  };
}

export async function processAndSaveModel(
  userId: string,
  storagePath: string,
): Promise<ModelMetadata> {
  assertOwnedStoragePath(userId, storagePath);
  const format = extractFormat(storagePath);

  const { data: blob, error: downloadError } = await supabaseAdmin.storage
    .from('models')
    .download(storagePath);

  if (downloadError || !blob) {
    throw new AppError(404, 'FILE_NOT_FOUND', 'Uploaded file could not be retrieved from storage');
  }

  const arrayBuffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  if (bytes.byteLength === 0 || bytes.byteLength > MAX_FILE_BYTES) {
    await supabaseAdmin.storage
      .from('models')
      .remove([storagePath])
      .catch(() => undefined);
    throw new AppError(400, 'INVALID_FILE_SIZE', 'File size must be between 1 byte and 50 MB');
  }

  let parsed;
  try {
    parsed = parseModel(format, bytes);
  } catch (err) {
    await supabaseAdmin.storage
      .from('models')
      .remove([storagePath])
      .catch(() => undefined);
    const msg = err instanceof Error ? err.message : 'Could not parse 3D model';
    throw new AppError(400, 'PARSE_ERROR', msg);
  }

  const fileName = storagePath.split('/').pop() ?? storagePath;

  const { data: inserted, error: insertError } = await supabaseAdmin
    .from('models')
    .insert({
      user_id: userId,
      owner: userId,
      file_name: fileName,
      format,
      size_bytes: bytes.byteLength,
      storage_path: storagePath,
      triangle_count: parsed.triangleCount,
      bounding_box: parsed.boundingBox,
      volume_cm3: parsed.volumeCm3,
      units: 'mm',
      is_watertight: parsed.isWatertight,
    })
    .select('*')
    .single();

  if (insertError || !inserted) {
    throw new AppError(
      500,
      'DATABASE_ERROR',
      insertError?.message ?? 'Could not save model metadata',
    );
  }

  return toModelMetadata(inserted as ModelRow);
}

export async function generateAndSaveAiModel(
  userId: string,
  input: GenerateModelInput,
): Promise<GenerateModelResult> {
  let artifact;
  try {
    artifact = await generateAiStlModel(input, {
      geminiApiKey: env.GEMINI_API_KEY,
      geminiModel: env.GEMINI_MODEL,
      groqApiKey: env.GROQ_API_KEY,
      groqModel: env.GROQ_MODEL,
      openRouterApiKey: env.OPENROUTER_API_KEY,
      openRouterModel: env.OPENROUTER_MODEL,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not generate 3D model';
    throw new AppError(400, 'AI_GENERATION_FAILED', msg);
  }

  let parsed;
  try {
    parsed = parseModel('stl', artifact.stlBytes);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Generated 3D mesh could not be validated';
    throw new AppError(500, 'PARSE_ERROR', msg);
  }

  const cleanName = sanitizeFileName(artifact.fileName);
  const storagePath = `${userId}/${crypto.randomUUID()}-${cleanName}`;

  const { error: uploadError } = await supabaseAdmin.storage
    .from('models')
    .upload(storagePath, artifact.stlBytes, {
      contentType: 'model/stl',
      upsert: false,
    });

  if (uploadError) {
    throw new AppError(
      500,
      'STORAGE_ERROR',
      uploadError.message ?? 'Could not save generated STL file',
    );
  }

  const { data: inserted, error: insertError } = await supabaseAdmin
    .from('models')
    .insert({
      user_id: userId,
      owner: userId,
      file_name: cleanName,
      format: 'stl',
      size_bytes: artifact.stlBytes.byteLength,
      storage_path: storagePath,
      triangle_count: parsed.triangleCount,
      bounding_box: parsed.boundingBox,
      volume_cm3: parsed.volumeCm3,
      units: 'mm',
      is_watertight: parsed.isWatertight,
    })
    .select('*')
    .single();

  if (insertError || !inserted) {
    await supabaseAdmin.storage
      .from('models')
      .remove([storagePath])
      .catch(() => undefined);
    throw new AppError(
      500,
      'DATABASE_ERROR',
      insertError?.message ?? 'Could not save generated model metadata',
    );
  }

  const { data: signed, error: signedError } = await supabaseAdmin.storage
    .from('models')
    .createSignedUrl(storagePath, 3600);

  if (signedError || !signed) {
    throw new AppError(
      500,
      'STORAGE_ERROR',
      signedError?.message ?? 'Could not generate preview URL for generated model',
    );
  }

  return {
    model: {
      ...toModelMetadata(inserted as ModelRow),
      viewUrl: signed.signedUrl,
    },
    design: artifact.design,
    engine: artifact.engine,
    assistantMessage: artifact.assistantMessage,
  };
}

export async function listModels(
  userId: string,
): Promise<(ModelMetadata & { viewUrl?: string })[]> {
  const { data, error } = await supabaseAdmin
    .from('models')
    .select('*')
    .or(`user_id.eq.${userId},owner.eq.${userId}`)
    .order('created_at', { ascending: false });

  if (error) {
    throw new AppError(500, 'DATABASE_ERROR', 'Could not load uploaded models');
  }

  const rows = (data as ModelRow[] | null) ?? [];
  const paths = rows.map((row) => row.storage_path).filter(Boolean);
  const signedByPath = new Map<string, string>();
  if (paths.length > 0) {
    const { data: signed } = await supabaseAdmin.storage
      .from('models')
      .createSignedUrls(paths, 3600);
    for (const item of signed ?? []) {
      if (item.path && item.signedUrl) {
        signedByPath.set(item.path, item.signedUrl);
      }
    }
  }

  return rows.map((row) => {
    const meta = toModelMetadata(row);
    const viewUrl = signedByPath.get(row.storage_path);
    return viewUrl ? { ...meta, viewUrl } : meta;
  });
}

export async function getModelById(userId: string, modelId: string): Promise<ModelDetails> {
  const { data: model, error } = await supabaseAdmin
    .from('models')
    .select('*')
    .eq('id', modelId)
    .maybeSingle();

  if (error || !model) {
    throw new AppError(404, 'NOT_FOUND', 'Model not found');
  }

  const row = model as ModelRow;
  const ownerId = row.owner ?? row.user_id;
  const isOwner = ownerId === userId;
  if (!isOwner) {
    const allowedProvider = await isProviderForModelOrder(userId, modelId);
    if (!allowedProvider) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this model');
    }
  }

  const { data: signed, error: signedError } = await supabaseAdmin.storage
    .from('models')
    .createSignedUrl(row.storage_path, 3600);

  if (signedError || !signed) {
    throw new AppError(
      500,
      'STORAGE_ERROR',
      signedError?.message ?? 'Could not generate download URL',
    );
  }

  return {
    ...toModelMetadata(row),
    viewUrl: signed.signedUrl,
  };
}

export async function deleteModel(userId: string, modelId: string): Promise<{ success: true }> {
  const { data: model, error } = await supabaseAdmin
    .from('models')
    .select('id, user_id, owner, storage_path')
    .eq('id', modelId)
    .maybeSingle();

  if (error || !model) {
    throw new AppError(404, 'NOT_FOUND', 'Model not found');
  }

  const ownerId = (model.owner as string | null) ?? (model.user_id as string | null);
  if (ownerId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'You can only delete your own models');
  }

  const { data: activeOrders } = await supabaseAdmin
    .from('orders')
    .select('id, status')
    .eq('model_id', modelId);
  const inUse = (activeOrders ?? []).some(
    (order) => !['COMPLETED', 'DECLINED', 'CANCELLED'].includes(order.status as string),
  );
  if (inUse) {
    throw new AppError(
      409,
      'MODEL_IN_USE',
      'This model is referenced by an active order and cannot be deleted',
    );
  }

  const { error: deleteError } = await supabaseAdmin.from('models').delete().eq('id', modelId);
  if (deleteError) {
    throw new AppError(500, 'DATABASE_ERROR', 'Could not delete model');
  }

  if (model.storage_path) {
    await supabaseAdmin.storage
      .from('models')
      .remove([model.storage_path as string])
      .catch(() => undefined);
  }

  return { success: true };
}
