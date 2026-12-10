import type { Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../middleware/error';
import {
  createUploadUrl,
  deleteModel,
  generateAndSaveAiModel,
  getModelById,
  listModels,
  processAndSaveModel,
} from './models.service';

export const uploadUrlSchema = z.object({
  fileName: z
    .string()
    .min(1, 'File name is required')
    .refine((name) => /\.(stl|obj)$/i.test(name), 'Only .stl and .obj files are supported'),
  sizeBytes: z
    .number()
    .int('File size must be an integer')
    .positive('File size must be positive')
    .max(52428800, 'File size exceeds maximum limit of 50 MB'),
});

export const createModelSchema = z.object({
  path: z.string().min(1, 'Storage path is required'),
});

const vec3Schema = z.tuple([z.number(), z.number(), z.number()]);

const designPartSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('box'),
    width: z.number().positive(),
    depth: z.number().positive(),
    height: z.number().positive(),
    position: vec3Schema,
    rotation: vec3Schema.optional(),
  }),
  z.object({
    type: z.literal('cylinder'),
    radiusBottom: z.number().positive(),
    radiusTop: z.number().min(0).optional(),
    height: z.number().positive(),
    segments: z.number().int().min(3).max(48).optional(),
    position: vec3Schema,
    rotation: vec3Schema.optional(),
  }),
  z.object({
    type: z.literal('tube'),
    outerRadius: z.number().positive(),
    innerRadius: z.number().positive(),
    height: z.number().positive(),
    segments: z.number().int().min(3).max(48).optional(),
    position: vec3Schema,
    rotation: vec3Schema.optional(),
  }),
  z.object({
    type: z.literal('sphere'),
    radius: z.number().positive(),
    segments: z.number().int().min(8).max(32).optional(),
    position: vec3Schema,
    rotation: vec3Schema.optional(),
  }),
  z.object({
    type: z.literal('torus'),
    majorRadius: z.number().positive(),
    minorRadius: z.number().positive(),
    radialSegments: z.number().int().min(8).max(28).optional(),
    tubularSegments: z.number().int().min(8).max(36).optional(),
    position: vec3Schema,
    rotation: vec3Schema.optional(),
  }),
  z.object({
    type: z.literal('wedge'),
    width: z.number().positive(),
    depth: z.number().positive(),
    height: z.number().positive(),
    position: vec3Schema,
    rotation: vec3Schema.optional(),
  }),
]);

export const generateModelSchema = z.object({
  prompt: z.string().trim().min(3, 'Please describe the 3D model (at least 3 characters)').max(600),
  targetSizeMm: z.number().min(10).max(240).optional(),
  previousSpec: z
    .object({
      name: z.string().min(1).max(80),
      summary: z.string().max(320),
      parts: z.array(designPartSchema).min(1).max(40),
    })
    .optional(),
});

export async function getUploadUrl(req: Request, res: Response): Promise<void> {
  const userId = req.user?.id;
  if (!userId) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  const { fileName, sizeBytes } = uploadUrlSchema.parse(req.body);
  const result = await createUploadUrl(userId, fileName, sizeBytes);

  res.status(200).json(result);
}

export async function createModel(req: Request, res: Response): Promise<void> {
  const userId = req.user?.id;
  if (!userId) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  const { path } = createModelSchema.parse(req.body);
  const metadata = await processAndSaveModel(userId, path);

  res.status(201).json(metadata);
}

export async function generateModel(req: Request, res: Response): Promise<void> {
  const userId = req.user?.id;
  if (!userId) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  const input = generateModelSchema.parse(req.body);
  const result = await generateAndSaveAiModel(userId, input);

  res.status(201).json(result);
}

export async function listUserModels(req: Request, res: Response): Promise<void> {
  const userId = req.user?.id;
  if (!userId) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  const models = await listModels(userId);
  res.status(200).json({ models });
}

export async function getModel(req: Request, res: Response): Promise<void> {
  const userId = req.user?.id;
  if (!userId) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  const { id } = req.params;
  if (!id) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Model ID is required');
  }

  const model = await getModelById(userId, id);
  res.status(200).json(model);
}

export async function deleteUserModel(req: Request, res: Response): Promise<void> {
  const userId = req.user?.id;
  if (!userId) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  const { id } = req.params;
  if (!id) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Model ID is required');
  }

  const result = await deleteModel(userId, id);
  res.status(200).json(result);
}
