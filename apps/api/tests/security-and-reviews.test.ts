jest.mock('../src/config/supabase', () => ({
  supabaseAdmin: {
    auth: { getUser: jest.fn() },
    storage: { from: jest.fn() },
    from: jest.fn(),
  },
}));

import request from 'supertest';
import { createApp } from '../src/app';
import { supabaseAdmin } from '../src/config/supabase';
import {
  assertOwnedStoragePath,
  deleteModel,
  extractFormat,
  getModelById,
} from '../src/modules/models/models.service';
import { parseStl } from '../src/modules/models/parser';
import { MAX_TRIANGLES } from '../src/modules/models/parser/utils';
import { createReviewSchema, progressSchema } from '../src/modules/orders/orders.schemas';
import {
  createOrderReview,
  phoneForOrder,
  startDemoPrint,
} from '../src/modules/orders/orders.service';

const app = createApp();
const fromMock = supabaseAdmin.from as jest.Mock;
const storageFromMock = supabaseAdmin.storage.from as jest.Mock;
const getUserMock = supabaseAdmin.auth.getUser as jest.Mock;

interface QueryResult {
  data: unknown;
  error: { code?: string; message?: string } | null;
}

function mockQuery(result: QueryResult) {
  const chain: Record<string, unknown> = {};
  const self = jest.fn(() => chain);
  chain.select = self;
  chain.insert = self;
  chain.update = self;
  chain.delete = self;
  chain.eq = self;
  chain.or = self;
  chain.in = self;
  chain.limit = self;
  chain.order = self;
  chain.maybeSingle = jest.fn().mockResolvedValue(result);
  chain.single = jest.fn().mockResolvedValue(result);
  chain.then = (onFulfilled?: (v: QueryResult) => unknown, onRejected?: (r: unknown) => unknown) =>
    Promise.resolve(result).then(onFulfilled, onRejected);
  return chain;
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Model security and management', () => {
  it('enforces owned storage paths and blocks directory traversal', () => {
    expect(() => assertOwnedStoragePath('user-1', 'user-1/abc-cube.stl')).not.toThrow();
    expect(() => assertOwnedStoragePath('user-1', 'user-2/abc-cube.stl')).toThrow(
      /does not belong/i,
    );
    expect(() => assertOwnedStoragePath('user-1', 'user-1/../user-2/cube.stl')).toThrow(
      /does not belong/i,
    );
    expect(() => assertOwnedStoragePath('user-1', 'user-1\\cube.stl')).toThrow(/does not belong/i);
  });

  it('rejects unsupported 3mf and invalid extensions early', () => {
    expect(extractFormat('part.stl')).toBe('stl');
    expect(extractFormat('part.OBJ')).toBe('obj');
    expect(() => extractFormat('part.3mf')).toThrow(/3MF files are not supported yet/i);
    expect(() => extractFormat('malware.exe')).toThrow(/Only \.stl and \.obj/i);
  });

  it('blocks unrelated users from fetching another user model (IDOR protection)', async () => {
    fromMock
      .mockReturnValueOnce(
        mockQuery({
          data: {
            id: 'model-1',
            user_id: 'owner-user',
            owner: 'owner-user',
            file_name: 'secret.stl',
            format: 'stl',
            size_bytes: 1024,
            storage_path: 'owner-user/secret.stl',
            triangle_count: 12,
            bounding_box: { x: 10, y: 10, z: 10 },
            volume_cm3: 1,
            units: 'mm',
            is_watertight: true,
            created_at: '2026-12-08T00:00:00.000Z',
          },
          error: null,
        }),
      )
      .mockReturnValueOnce(mockQuery({ data: null, error: null }));

    await expect(getModelById('attacker-user', 'model-1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });

  it('allows the assigned provider of an order to access the customer model', async () => {
    fromMock
      .mockReturnValueOnce(
        mockQuery({
          data: {
            id: 'model-1',
            user_id: 'customer-user',
            owner: 'customer-user',
            file_name: 'bracket.stl',
            format: 'stl',
            size_bytes: 2048,
            storage_path: 'customer-user/bracket.stl',
            triangle_count: 12,
            bounding_box: { x: 20, y: 10, z: 5 },
            volume_cm3: 1,
            units: 'mm',
            is_watertight: true,
            created_at: '2026-12-08T00:00:00.000Z',
          },
          error: null,
        }),
      )
      .mockReturnValueOnce(mockQuery({ data: { id: 'provider-1' }, error: null }))
      .mockReturnValueOnce(mockQuery({ data: [{ id: 'printer-1' }], error: null }))
      .mockReturnValueOnce(mockQuery({ data: { id: 'order-1' }, error: null }));

    storageFromMock.mockReturnValue({
      createSignedUrl: jest.fn().mockResolvedValue({
        data: { signedUrl: 'https://storage.example.com/signed-bracket.stl' },
        error: null,
      }),
    });

    const result = await getModelById('provider-user', 'model-1');
    expect(result.viewUrl).toBe('https://storage.example.com/signed-bracket.stl');
  });

  it('refuses to delete a model referenced by an active order', async () => {
    fromMock
      .mockReturnValueOnce(
        mockQuery({
          data: {
            id: 'model-1',
            user_id: 'owner-user',
            owner: 'owner-user',
            storage_path: 'owner-user/part.stl',
          },
          error: null,
        }),
      )
      .mockReturnValueOnce(
        mockQuery({ data: [{ id: 'order-1', status: 'PRINTING' }], error: null }),
      );

    await expect(deleteModel('owner-user', 'model-1')).rejects.toMatchObject({
      statusCode: 409,
      code: 'MODEL_IN_USE',
    });
  });
});

describe('Mesh parser DoS guard', () => {
  it('rejects binary STL claiming more than MAX_TRIANGLES', () => {
    const tooMany = MAX_TRIANGLES + 1;
    const buffer = new Uint8Array(84 + tooMany * 50);
    new DataView(buffer.buffer).setUint32(80, tooMany, true);
    expect(() => parseStl(buffer)).toThrow(/exceeds maximum supported triangle count/i);
  });
});

describe('Order privacy, validation, demo gating and reviews', () => {
  it('hides individual provider phone numbers until the order is confirmed', () => {
    expect(phoneForOrder('PENDING_ACCEPTANCE', 'INDIVIDUAL', '+66 81-000-0000')).toBeNull();
    expect(phoneForOrder('DECLINED', 'INDIVIDUAL', '+66 81-000-0000')).toBeNull();
    expect(phoneForOrder('CANCELLED', 'INDIVIDUAL', '+66 81-000-0000')).toBeNull();
    expect(phoneForOrder('CONFIRMED', 'INDIVIDUAL', '+66 81-000-0000')).toBe('+66 81-000-0000');
    expect(phoneForOrder('PENDING_ACCEPTANCE', 'LAB', '+66 2-000-0000')).toBe('+66 2-000-0000');
  });

  it('requires integer progress values and valid review ratings', () => {
    expect(progressSchema.safeParse({ progress: 50 }).success).toBe(true);
    expect(progressSchema.safeParse({ progress: 45.5 }).success).toBe(false);

    expect(createReviewSchema.safeParse({ rating: 5, comment: 'Great print!' }).success).toBe(true);
    expect(createReviewSchema.safeParse({ rating: 0 }).success).toBe(false);
    expect(createReviewSchema.safeParse({ rating: 6 }).success).toBe(false);
  });

  it('disables the demo print helper in production unless explicitly enabled', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevEnable = process.env.ENABLE_DEMO_ENDPOINTS;
    process.env.NODE_ENV = 'production';
    delete process.env.ENABLE_DEMO_ENDPOINTS;

    try {
      await expect(startDemoPrint('provider-user', 'order-1')).rejects.toMatchObject({
        statusCode: 403,
        code: 'DEMO_DISABLED',
      });
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      if (prevEnable !== undefined) process.env.ENABLE_DEMO_ENDPOINTS = prevEnable;
    }
  });

  it('rejects reviewing an order that has not been picked up or completed', async () => {
    fromMock
      .mockReturnValueOnce(
        mockQuery({
          data: {
            id: 'order-1',
            order_number: 'ABC1234',
            user_id: 'customer-1',
            model_id: 'model-1',
            printer_id: 'printer-1',
            material: 'PLA',
            quality: 'STANDARD',
            infill: 20,
            quantity: 1,
            price_snapshot: 25,
            status: 'PRINTING',
            progress: 50,
            eta: null,
            created_at: '2026-12-08T00:00:00.000Z',
            updated_at: '2026-12-08T00:00:00.000Z',
            printers: { id: 'printer-1', name: 'Prusa MK4', provider_id: 'provider-1' },
            order_status_events: [],
          },
          error: null,
        }),
      )
      .mockReturnValueOnce(mockQuery({ data: { provider_id: 'provider-1' }, error: null }))
      .mockReturnValueOnce(
        mockQuery({
          data: {
            id: 'provider-1',
            user_id: 'provider-user',
            type: 'LAB',
            display_name: 'Campus Lab',
            pickup_area: 'Bang Khen',
            pickup_address: 'Room 204',
          },
          error: null,
        }),
      )
      .mockReturnValueOnce(mockQuery({ data: null, error: null }))
      .mockReturnValueOnce(mockQuery({ data: null, error: null }));

    await expect(
      createOrderReview('customer-1', 'order-1', { rating: 5, comment: 'Too early' }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'ORDER_NOT_REVIEWABLE',
    });
  });

  it('creates a verified review via POST /api/v1/orders/:id/review', async () => {
    getUserMock.mockResolvedValue({
      data: { user: { id: 'customer-1', email: 'c@example.com' } },
      error: null,
    });
    fromMock
      .mockReturnValueOnce(
        mockQuery({
          data: {
            id: '11111111-1111-4111-8111-111111111111',
            order_number: 'ABC1234',
            user_id: 'customer-1',
            model_id: 'model-1',
            printer_id: 'printer-1',
            material: 'PLA',
            quality: 'STANDARD',
            infill: 20,
            quantity: 1,
            price_snapshot: 25,
            status: 'COMPLETED',
            progress: 100,
            eta: null,
            created_at: '2026-12-08T00:00:00.000Z',
            updated_at: '2026-12-08T00:00:00.000Z',
            printers: { id: 'printer-1', name: 'Prusa MK4', provider_id: 'provider-1' },
            order_status_events: [],
          },
          error: null,
        }),
      )
      .mockReturnValueOnce(mockQuery({ data: { provider_id: 'provider-1' }, error: null }))
      .mockReturnValueOnce(
        mockQuery({
          data: {
            id: 'provider-1',
            user_id: 'provider-user',
            type: 'LAB',
            display_name: 'Campus Lab',
            pickup_area: 'Bang Khen',
            pickup_address: 'Room 204',
          },
          error: null,
        }),
      )
      .mockReturnValueOnce(mockQuery({ data: null, error: null }))
      .mockReturnValueOnce(
        mockQuery({ data: { id: 'customer-1', full_name: 'Ada', phone: null }, error: null }),
      )
      .mockReturnValueOnce(
        mockQuery({
          data: {
            id: 'review-1',
            order_id: '11111111-1111-4111-8111-111111111111',
            provider_id: 'provider-1',
            customer_id: 'customer-1',
            rating: 5,
            comment: 'Super clean layers!',
            created_at: '2026-12-08T01:00:00.000Z',
          },
          error: null,
        }),
      )
      .mockReturnValueOnce(
        mockQuery({ data: { id: 'customer-1', full_name: 'Ada', phone: null }, error: null }),
      );

    const res = await request(app)
      .post('/api/v1/orders/11111111-1111-4111-8111-111111111111/review')
      .set('Authorization', 'Bearer token')
      .send({ rating: 5, comment: 'Super clean layers!' });

    expect(res.status).toBe(201);
    expect(res.body.review).toMatchObject({
      id: 'review-1',
      rating: 5,
      comment: 'Super clean layers!',
      customerName: 'Ada',
    });
  });
});

describe('GET /api/v1/providers/:id', () => {
  it('rejects malformed provider UUIDs', async () => {
    const res = await request(app).get('/api/v1/providers/not-a-uuid');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns public maker detail with rating, completed jobs, and reviews without leaking private fields', async () => {
    const providerId = '20000000-0000-4000-8000-000000000001';
    fromMock
      .mockReturnValueOnce(
        mockQuery({
          data: {
            id: providerId,
            user_id: '10000000-0000-4000-8000-000000000001',
            type: 'LAB',
            display_name: 'Engineering Fab Lab',
            bio: 'Campus lab',
            description: 'Campus lab',
            photo_url: null,
            pickup_area: 'Bang Khen Campus',
            pickup_address: 'Room 204',
            latitude: 13.8708,
            longitude: 100.6053,
            status: 'active',
            turnaround_days: 2,
            max_active_orders: 12,
            is_open: true,
            max_queue_size: 12,
            pickup_hours: {},
            is_verified: true,
            email_verified_at: null,
            phone_verified_at: null,
            created_at: '2026-12-01T00:00:00.000Z',
            updated_at: '2026-12-01T00:00:00.000Z',
          },
          error: null,
        }),
      )
      .mockReturnValueOnce(
        mockQuery({
          data: { exact_latitude: 13.8708, exact_longitude: 100.6053 },
          error: null,
        }),
      )
      .mockReturnValueOnce(
        mockQuery({
          data: [
            {
              id: 'printer-1',
              provider_id: providerId,
              name: 'Prusa XL',
              model_name: 'Prusa XL',
              build_volume: { x: 360, y: 360, z: 360 },
              materials: ['PLA', 'PETG'],
              best_quality: 'HIGH',
              is_active: true,
              printer_materials: [
                { material: 'PLA', rate_per_cm3: 0.05, minimum_order: 1.5, colors: ['Black'] },
              ],
            },
          ],
          error: null,
        }),
      )
      .mockReturnValueOnce(
        mockQuery({
          data: [
            {
              id: 'rev-1',
              order_id: 'ord-1',
              provider_id: providerId,
              customer_id: 'cust-1',
              rating: 5,
              comment: 'Fast turnaround',
              created_at: '2026-12-07T00:00:00.000Z',
            },
          ],
          error: null,
        }),
      )
      .mockReturnValueOnce(
        mockQuery({
          data: [
            { id: 'ord-1', status: 'COMPLETED' },
            { id: 'ord-2', status: 'PRINTING' },
          ],
          error: null,
        }),
      )
      .mockReturnValueOnce(
        mockQuery({
          data: [{ id: 'cust-1', full_name: 'Somchai' }],
          error: null,
        }),
      );

    const res = await request(app).get(`/api/v1/providers/${providerId}?lat=13.8708&lng=100.6053`);
    expect(res.status).toBe(200);
    expect(res.body.provider).toMatchObject({
      id: providerId,
      displayName: 'Engineering Fab Lab',
      rating: 5,
      reviewCount: 1,
      completedJobs: 1,
      distanceKm: 0,
    });
    expect(res.body.provider.reviews[0].customerName).toBe('Somchai');
    expect(JSON.stringify(res.body)).not.toContain('Room 204');
  });
});
