import { z } from 'zod';

const uuid = z.string().uuid();
const material = z.enum(['PLA', 'ABS', 'PETG', 'TPU']);
const quality = z.enum(['DRAFT', 'STANDARD', 'HIGH']);
const status = z.enum([
  'PENDING_ACCEPTANCE',
  'CONFIRMED',
  'IN_QUEUE',
  'PRINTING',
  'READY_FOR_PICKUP',
  'PICKED_UP',
  'COMPLETED',
  'DECLINED',
  'CANCELLED',
]);

/** Accepts the new camelCase marketplace body and the legacy snake_case body. */
export const createOrderSchema = z
  .object({
    modelId: uuid.optional(),
    model_id: uuid.optional(),
    providerId: uuid.optional(),
    provider_id: uuid.optional(),
    printerId: uuid.optional(),
    printer_id: uuid.optional(),
    material,
    quality,
    quantity: z.number().int().positive().default(1),
    color: z.string().max(60).optional(),
    paymentMethod: z.enum(['CASH_ON_PICKUP', 'PROMPTPAY']).optional(),
    payment_method: z.enum(['CASH_ON_PICKUP', 'PROMPTPAY']).optional(),
    infill: z.number().int().min(0).max(100).default(20),
  })
  .refine((value) => Boolean(value.modelId ?? value.model_id), {
    message: 'modelId is required',
    path: ['modelId'],
  })
  .refine(
    (value) =>
      Boolean(value.providerId ?? value.provider_id ?? value.printerId ?? value.printer_id),
    {
      message: 'providerId or printerId is required',
      path: ['providerId'],
    },
  )
  .transform((value) => {
    const providerId = value.providerId ?? value.provider_id;
    const printerId = value.printerId ?? value.printer_id;
    return {
      modelId: (value.modelId ?? value.model_id) as string,
      providerOrPrinterId: (providerId ?? printerId) as string,
      material: value.material,
      quality: value.quality,
      quantity: value.quantity,
      color: value.color ?? null,
      paymentMethod: value.paymentMethod ?? value.payment_method ?? 'CASH_ON_PICKUP',
      infill: value.infill,
      usedProviderId: Boolean(providerId),
    };
  });

export const progressSchema = z.object({
  progress: z.number().int('progress must be an integer').min(0).max(100),
  status: status.optional(),
});

export const statusSchema = z.object({
  status,
  notes: z.string().max(1000).optional(),
});

export const createMessageSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});

export const createReviewSchema = z.object({
  rating: z.number().int('rating must be between 1 and 5').min(1).max(5),
  comment: z.string().trim().max(1000).default(''),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type ProgressInput = z.infer<typeof progressSchema>;
export type StatusInput = z.infer<typeof statusSchema>;
export type CreateMessageInput = z.infer<typeof createMessageSchema>;
export type CreateReviewInput = z.infer<typeof createReviewSchema>;
