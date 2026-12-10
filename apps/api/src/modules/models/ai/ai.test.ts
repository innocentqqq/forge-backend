import { parseStl } from '../parser/stl';
import {
  compileDesignToTriangles,
  encodeBinaryStl,
  generateAiStlModel,
  validateAndNormalizeDesignSpec,
} from './index';

describe('AI 3D geometry compiler & STL writer', () => {
  it('compiles every primitive type into a watertight binary STL with accurate metrics', () => {
    const primitives = [
      {
        name: '10mm cube',
        part: {
          type: 'box' as const,
          width: 10,
          depth: 10,
          height: 10,
          position: [0, 0, 5] as [number, number, number],
        },
        expectedVolume: 1,
      },
      {
        name: 'cylinder',
        part: {
          type: 'cylinder' as const,
          radiusBottom: 10,
          radiusTop: 10,
          height: 20,
          segments: 32,
          position: [0, 0, 10] as [number, number, number],
        },
        expectedVolume: (Math.PI * 10 * 10 * 20) / 1000,
      },
      {
        name: 'cone',
        part: {
          type: 'cylinder' as const,
          radiusBottom: 10,
          radiusTop: 0,
          height: 30,
          segments: 32,
          position: [0, 0, 15] as [number, number, number],
        },
        expectedVolume: (Math.PI * 10 * 10 * 30) / 3000,
      },
      {
        name: 'hollow tube',
        part: {
          type: 'tube' as const,
          outerRadius: 20,
          innerRadius: 15,
          height: 40,
          segments: 32,
          position: [0, 0, 20] as [number, number, number],
        },
        expectedVolume: (Math.PI * (20 * 20 - 15 * 15) * 40) / 1000,
      },
      {
        name: 'sphere',
        part: {
          type: 'sphere' as const,
          radius: 15,
          segments: 24,
          position: [0, 0, 15] as [number, number, number],
        },
        expectedVolume: ((4 / 3) * Math.PI * 15 ** 3) / 1000,
      },
      {
        name: 'torus',
        part: {
          type: 'torus' as const,
          majorRadius: 20,
          minorRadius: 5,
          radialSegments: 16,
          tubularSegments: 24,
          position: [0, 0, 5] as [number, number, number],
        },
        expectedVolume: (2 * Math.PI * Math.PI * 20 * 5 * 5) / 1000,
      },
      {
        name: 'wedge',
        part: {
          type: 'wedge' as const,
          width: 20,
          depth: 10,
          height: 10,
          position: [0, 0, 5] as [number, number, number],
        },
        expectedVolume: (20 * 10 * 10) / 2000,
      },
    ];

    for (const item of primitives) {
      const tris = compileDesignToTriangles({
        name: item.name,
        summary: item.name,
        parts: [item.part],
      });
      const stl = encodeBinaryStl(tris, item.name);
      const parsed = parseStl(stl);

      expect(parsed.isWatertight).toBe(true);
      expect(parsed.volumeCm3).toBeGreaterThan(item.expectedVolume * 0.92);
      expect(parsed.volumeCm3).toBeLessThan(item.expectedVolume * 1.05);
    }
  });

  it('uniformly scales a design to targetSizeMm when requested', () => {
    const tris = compileDesignToTriangles(
      {
        name: 'Box',
        summary: 'Box',
        parts: [{ type: 'box', width: 20, depth: 10, height: 10, position: [0, 0, 5] }],
      },
      100,
    );
    const parsed = parseStl(encodeBinaryStl(tris));
    expect(parsed.boundingBox.x).toBeCloseTo(100, 1);
    expect(parsed.boundingBox.y).toBeCloseTo(50, 1);
    expect(parsed.boundingBox.z).toBeCloseTo(50, 1);
    expect(parsed.isWatertight).toBe(true);
  });

  it('clamps out-of-range dimensions and rejects empty specs', () => {
    const sanitized = validateAndNormalizeDesignSpec({
      name: 'Oversized',
      summary: 'Test',
      parts: [{ type: 'box', width: 9999, depth: -5, height: 50, position: [0, 0, 25] }],
    });
    expect(sanitized.parts[0]).toMatchObject({
      type: 'box',
      width: 260,
      depth: 1,
      height: 50,
    });
    expect(() =>
      validateAndNormalizeDesignSpec({ name: 'Empty', summary: 'x', parts: [] }),
    ).toThrow();
  });
});

describe('AI 3D Designer agent', () => {
  it('uses Gemini free-tier API when GEMINI_API_KEY is configured', async () => {
    const mockFetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    name: 'Minimalist Card Stand',
                    summary: 'Compact 70mm desktop card holder with angled slot.',
                    parts: [
                      { type: 'box', width: 70, depth: 40, height: 8, position: [0, 0, 4] },
                      { type: 'wedge', width: 70, depth: 20, height: 35, position: [0, 10, 24] },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
      text: async () => '',
    })) as unknown as typeof fetch;

    const result = await generateAiStlModel(
      { prompt: 'Minimalist business card stand' },
      { geminiApiKey: 'test-free-gemini-key', fetchImpl: mockFetch },
    );

    expect(result.engine).toBe('gemini');
    expect(result.fileName).toBe('minimalist-card-stand.stl');
    const parsed = parseStl(result.stlBytes);
    expect(parsed.isWatertight).toBe(true);
    expect(parsed.triangleCount).toBeGreaterThan(12);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('retries fallback Gemini model candidates when the first model returns 404', async () => {
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: async () => '{"error":{"message":"Model no longer available"}}',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  { thought: true, text: 'internal reasoning' },
                  {
                    text: JSON.stringify({
                      name: 'Desk Phone Stand',
                      summary: 'Angled desktop phone stand with cable cutout.',
                      parts: [
                        { type: 'box', width: 75, depth: 80, height: 8, position: [0, 0, 4] },
                        { type: 'wedge', width: 75, depth: 30, height: 55, position: [0, 15, 34] },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        text: async () => '',
      }) as unknown as typeof fetch;

    const result = await generateAiStlModel(
      { prompt: 'Desk phone stand' },
      { geminiApiKey: 'test-free-gemini-key', fetchImpl: mockFetch },
    );

    expect(result.engine).toBe('gemini');
    expect(result.fileName).toBe('desk-phone-stand.stl');
    expect(parseStl(result.stlBytes).isWatertight).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('falls back cleanly to built-in parametric designer when no key is set and supports refinements', async () => {
    const initial = await generateAiStlModel({ prompt: 'Hexagonal pen holder cup' });
    expect(initial.engine).toBe('parametric');
    expect(initial.fileName).toBe('hexagonal-pen-holder.stl');

    const initialMetrics = parseStl(initial.stlBytes);
    expect(initialMetrics.isWatertight).toBe(true);

    const refined = await generateAiStlModel({
      prompt: 'Make it taller',
      previousSpec: initial.design,
    });
    const refinedMetrics = parseStl(refined.stlBytes);
    expect(refinedMetrics.isWatertight).toBe(true);
    expect(refinedMetrics.boundingBox.z).toBeGreaterThan(initialMetrics.boundingBox.z);
  });
});
