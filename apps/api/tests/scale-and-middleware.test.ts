jest.mock('../src/config/supabase', () => ({
  supabaseAdmin: {
    auth: { getUser: jest.fn() },
    from: jest.fn(),
  },
}));

import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app';
import { supabaseAdmin } from '../src/config/supabase';
import { errorHandler } from '../src/middleware/error';
import { createRateLimiter } from '../src/middleware/rate-limit';
import { sendPushToUser } from '../src/modules/notifications/push.service';
import { listCustomerOrders } from '../src/modules/orders/orders.service';

const app = createApp();
const fromMock = supabaseAdmin.from as jest.Mock;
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
  chain.upsert = self;
  chain.update = self;
  chain.delete = self;
  chain.eq = self;
  chain.in = self;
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

describe('Rate limiter middleware', () => {
  it('allows up to max requests and returns 429 RATE_LIMITED with Retry-After after limit', async () => {
    const testApp = express();
    testApp.use(
      createRateLimiter({
        windowMs: 60_000,
        max: 2,
        keyPrefix: 'unit',
        enabledInTest: true,
      }),
    );
    testApp.get('/ping', (_req, res) => res.status(200).json({ ok: true }));
    testApp.use(errorHandler);

    const first = await request(testApp).get('/ping');
    expect(first.status).toBe(200);
    expect(first.headers['x-ratelimit-limit']).toBe('2');
    expect(first.headers['x-ratelimit-remaining']).toBe('1');

    const second = await request(testApp).get('/ping');
    expect(second.status).toBe(200);
    expect(second.headers['x-ratelimit-remaining']).toBe('0');

    const third = await request(testApp).get('/ping');
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('RATE_LIMITED');
    expect(Number(third.headers['retry-after'])).toBeGreaterThanOrEqual(1);
  });
});

describe('Observability and deep health check', () => {
  it('sets X-Request-Id header and honors incoming x-request-id', async () => {
    const generated = await request(app).get('/health');
    expect(generated.status).toBe(200);
    expect(generated.headers['x-request-id']).toBeTruthy();

    const echoed = await request(app).get('/health').set('x-request-id', 'req-custom-123');
    expect(echoed.headers['x-request-id']).toBe('req-custom-123');
  });

  it('probes database on /health?deep=1 and reports 200 ok or 503 degraded', async () => {
    fromMock.mockReturnValueOnce(mockQuery({ data: null, error: null }));
    const okRes = await request(app).get('/health?deep=1');
    expect(okRes.status).toBe(200);
    expect(okRes.body).toMatchObject({ status: 'ok', database: 'ok' });

    fromMock.mockReturnValueOnce(mockQuery({ data: null, error: { message: 'db down' } }));
    const badRes = await request(app).get('/health?deep=1');
    expect(badRes.status).toBe(503);
    expect(badRes.body).toMatchObject({ status: 'degraded', database: 'degraded' });
  });
});

describe('Provider search filters and pagination', () => {
  const modelId = '11111111-1111-4111-8111-111111111111';
  const model = { bounding_box: { x: 100, y: 100, z: 100 }, volume_cm3: 50 };
  const sampleProviders = [
    {
      id: 'p-small',
      type: 'INDIVIDUAL',
      display_name: 'Small Bed',
      latitude: 13.875,
      longitude: 100.608,
      is_open: true,
      max_queue_size: 2,
      is_verified: false,
      printers: [
        {
          id: 'pr-1',
          provider_id: 'p-small',
          build_volume: { x: 80, y: 80, z: 80 },
          materials: ['PLA'],
          price_per_cm3: 0.04,
          est_completion_hours_per_unit: 8,
          lat: 13.875,
          lng: 100.608,
        },
      ],
    },
    {
      id: 'p-verified',
      type: 'LAB',
      display_name: 'Verified Lab',
      latitude: 13.874,
      longitude: 100.607,
      is_open: true,
      max_queue_size: 10,
      is_verified: true,
      printers: [
        {
          id: 'pr-2',
          provider_id: 'p-verified',
          build_volume: { x: 250, y: 250, z: 250 },
          materials: ['PLA'],
          price_per_cm3: 0.05,
          est_completion_hours_per_unit: 12,
          lat: 13.874,
          lng: 100.607,
        },
      ],
    },
    {
      id: 'p-far',
      type: 'LAB',
      display_name: 'Far Lab',
      latitude: 14.5,
      longitude: 101.0,
      is_open: true,
      max_queue_size: 5,
      is_verified: true,
      printers: [
        {
          id: 'pr-3',
          provider_id: 'p-far',
          build_volume: { x: 300, y: 300, z: 300 },
          materials: ['PLA'],
          price_per_cm3: 0.05,
          est_completion_hours_per_unit: 24,
          lat: 14.5,
          lng: 101.0,
        },
      ],
    },
  ];

  function setupSearchMock() {
    fromMock.mockImplementation((table: string) => {
      if (table === 'models') return mockQuery({ data: model, error: null });
      if (table === 'providers') return mockQuery({ data: sampleProviders, error: null });
      throw new Error(`Unexpected table ${table}`);
    });
  }

  it('filters by fitsOnly, verifiedOnly, maxDistanceKm and supports limit/offset', async () => {
    setupSearchMock();
    const res = await request(app).get(
      `/api/v1/providers?modelId=${modelId}&fitsOnly=true&verifiedOnly=true&maxDistanceKm=20`,
    );
    expect(res.status).toBe(200);
    expect(res.body.providers.map((p: { id: string }) => p.id)).toEqual(['p-verified']);

    setupSearchMock();
    const paged = await request(app).get(`/api/v1/providers?modelId=${modelId}&limit=1&offset=1`);
    expect(paged.status).toBe(200);
    expect(paged.body.providers).toHaveLength(1);
  });
});

describe('Batch order hydration (no N+1 queries)', () => {
  it('loads multiple customer orders with constant number of batch queries', async () => {
    const orders = [
      {
        id: 'o-1',
        order_number: 'AAA1111',
        user_id: 'cust-1',
        model_id: 'm-1',
        printer_id: 'pr-1',
        material: 'PLA',
        quality: 'STANDARD',
        infill: 20,
        quantity: 1,
        price_snapshot: 10,
        status: 'CONFIRMED',
        progress: 10,
        eta: null,
        created_at: '2026-12-08T00:00:00.000Z',
        updated_at: '2026-12-08T00:00:00.000Z',
        printers: { id: 'pr-1', name: 'Prusa 1', provider_id: 'prov-1' },
        order_status_events: [],
      },
      {
        id: 'o-2',
        order_number: 'BBB2222',
        user_id: 'cust-1',
        model_id: 'm-2',
        printer_id: 'pr-2',
        material: 'PETG',
        quality: 'HIGH',
        infill: 20,
        quantity: 2,
        price_snapshot: 25,
        status: 'PENDING_ACCEPTANCE',
        progress: 0,
        eta: null,
        created_at: '2026-12-07T00:00:00.000Z',
        updated_at: '2026-12-07T00:00:00.000Z',
        printers: { id: 'pr-2', name: 'Bambu 2', provider_id: 'prov-2' },
        order_status_events: [],
      },
    ];

    fromMock
      .mockReturnValueOnce(mockQuery({ data: orders, error: null }))
      .mockReturnValueOnce(
        mockQuery({ data: [{ id: 'cust-1', full_name: 'Ada', phone: '+66 81' }], error: null }),
      )
      .mockReturnValueOnce(
        mockQuery({
          data: [
            {
              id: 'prov-1',
              type: 'LAB',
              display_name: 'Fab Lab',
              pickup_area: 'Campus',
              pickup_address: 'Room 1',
            },
            {
              id: 'prov-2',
              type: 'INDIVIDUAL',
              display_name: 'Maker Two',
              pickup_area: 'Lak Si',
              pickup_address: 'BTS Exit',
            },
          ],
          error: null,
        }),
      )
      .mockReturnValueOnce(
        mockQuery({
          data: [
            { provider_id: 'prov-1', exact_address: 'Room 1', contact_phone: '+66 2-111' },
            { provider_id: 'prov-2', exact_address: 'Secret St', contact_phone: '+66 81-222' },
          ],
          error: null,
        }),
      );

    const hydrated = await listCustomerOrders('cust-1');
    expect(hydrated).toHaveLength(2);
    // Exactly 4 queries total regardless of order count: orders + profiles + providers + provider_private.
    expect(fromMock).toHaveBeenCalledTimes(4);
    expect(hydrated[0]?.provider?.phone).toBe('+66 2-111');
    // Pending individual order still hides private phone & exact address.
    expect(hydrated[1]?.provider?.phone).toBeNull();
    expect(hydrated[1]?.provider?.pickupAddress).toBeNull();
  });
});

describe('Push token registration routes', () => {
  it('registers and deletes an Expo push token for the authenticated user', async () => {
    getUserMock.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'u@example.com' } },
      error: null,
    });
    fromMock.mockReturnValue(mockQuery({ data: null, error: null }));

    const reg = await request(app)
      .post('/api/v1/profile/push-token')
      .set('Authorization', 'Bearer token')
      .send({ token: 'ExponentPushToken[xxxxxxxxxxxx]', platform: 'ios' });
    expect(reg.status).toBe(200);
    expect(reg.body).toEqual({ success: true });

    const del = await request(app)
      .delete('/api/v1/profile/push-token')
      .set('Authorization', 'Bearer token')
      .send({ token: 'ExponentPushToken[xxxxxxxxxxxx]' });
    expect(del.status).toBe(200);
    expect(del.body).toEqual({ success: true });
  });

  it('dispatches Expo push payloads when user has push enabled and valid tokens', async () => {
    const prev = process.env.ENABLE_PUSH_IN_TEST;
    process.env.ENABLE_PUSH_IN_TEST = 'true';
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true } as Response);

    try {
      fromMock
        .mockReturnValueOnce(
          mockQuery({ data: { notify_push: true, notify_order_updates: true }, error: null }),
        )
        .mockReturnValueOnce(
          mockQuery({ data: [{ token: 'ExponentPushToken[abc123456789]' }], error: null }),
        );

      await sendPushToUser('user-1', { title: 'Order ready', body: 'Ready for pickup' }, 'order');

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy.mock.calls[0]?.[0]).toBe('https://exp.host/--/api/v2/push/send');
    } finally {
      fetchSpy.mockRestore();
      if (prev === undefined) delete process.env.ENABLE_PUSH_IN_TEST;
      else process.env.ENABLE_PUSH_IN_TEST = prev;
    }
  });
});
