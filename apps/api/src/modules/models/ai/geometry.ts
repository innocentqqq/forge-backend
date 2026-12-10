import type { AiDesignPart, AiDesignSpec } from '@forge/types';
import type { Triangle } from '../parser/types.ts';

type Vec3 = [number, number, number];

const MAX_PARTS = 40;
const MIN_DIM_MM = 1;
const MAX_DIM_MM = 260;
const MIN_SEGMENTS = 3;
const MAX_SEGMENTS = 48;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function finiteNumber(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeVec3(value: unknown, fallback: Vec3 = [0, 0, 0], maxAbs = 300): Vec3 {
  if (!Array.isArray(value) || value.length < 3) {
    return fallback;
  }
  return [
    clamp(finiteNumber(value[0], fallback[0]), -maxAbs, maxAbs),
    clamp(finiteNumber(value[1], fallback[1]), -maxAbs, maxAbs),
    clamp(finiteNumber(value[2], fallback[2]), -maxAbs, maxAbs),
  ];
}

function normalizeRotation(value: unknown): Vec3 | undefined {
  if (!Array.isArray(value) || value.length < 3) return undefined;
  const rx = clamp(finiteNumber(value[0], 0), -360, 360);
  const ry = clamp(finiteNumber(value[1], 0), -360, 360);
  const rz = clamp(finiteNumber(value[2], 0), -360, 360);
  if (rx === 0 && ry === 0 && rz === 0) return undefined;
  return [rx, ry, rz];
}

/**
 * Validates and clamps an untrusted LLM/user JSON design spec into a safe,
 * printable AiDesignSpec. Throws only if no valid parts can be recovered.
 */
export function validateAndNormalizeDesignSpec(raw: unknown): AiDesignSpec {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Design specification must be an object');
  }
  const obj = raw as Record<string, unknown>;
  const rawName = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'AI 3D Model';
  const rawSummary =
    typeof obj.summary === 'string' && obj.summary.trim()
      ? obj.summary.trim()
      : 'Custom parametric 3D model generated for printing.';
  const rawParts = Array.isArray(obj.parts) ? obj.parts : [];

  const parts: AiDesignPart[] = [];
  for (const candidate of rawParts.slice(0, MAX_PARTS)) {
    if (!candidate || typeof candidate !== 'object') continue;
    const item = candidate as Record<string, unknown>;
    const type = typeof item.type === 'string' ? item.type.toLowerCase().trim() : '';
    const position = normalizeVec3(item.position, [0, 0, 0], 250);
    const rotation = normalizeRotation(item.rotation);

    if (type === 'box') {
      parts.push({
        type: 'box',
        width: clamp(finiteNumber(item.width, 30), MIN_DIM_MM, MAX_DIM_MM),
        depth: clamp(finiteNumber(item.depth, 30), MIN_DIM_MM, MAX_DIM_MM),
        height: clamp(finiteNumber(item.height, 30), MIN_DIM_MM, MAX_DIM_MM),
        position,
        ...(rotation ? { rotation } : {}),
      });
    } else if (type === 'cylinder') {
      const radiusBottom = clamp(
        finiteNumber(item.radiusBottom ?? item.radius, 15),
        MIN_DIM_MM,
        MAX_DIM_MM / 2,
      );
      const radiusTop = clamp(
        finiteNumber(item.radiusTop ?? item.radiusBottom ?? item.radius, radiusBottom),
        0,
        MAX_DIM_MM / 2,
      );
      const height = clamp(finiteNumber(item.height, 30), MIN_DIM_MM, MAX_DIM_MM);
      const segments = Math.round(
        clamp(finiteNumber(item.segments, 24), MIN_SEGMENTS, MAX_SEGMENTS),
      );
      parts.push({
        type: 'cylinder',
        radiusBottom,
        radiusTop,
        height,
        segments,
        position,
        ...(rotation ? { rotation } : {}),
      });
    } else if (type === 'tube') {
      const outerRadius = clamp(finiteNumber(item.outerRadius, 25), 2, MAX_DIM_MM / 2);
      const maxInner = Math.max(1, outerRadius - 1.2);
      const innerRadius = clamp(finiteNumber(item.innerRadius, outerRadius * 0.78), 0.5, maxInner);
      const height = clamp(finiteNumber(item.height, 40), MIN_DIM_MM, MAX_DIM_MM);
      const segments = Math.round(
        clamp(finiteNumber(item.segments, 28), MIN_SEGMENTS, MAX_SEGMENTS),
      );
      parts.push({
        type: 'tube',
        outerRadius,
        innerRadius,
        height,
        segments,
        position,
        ...(rotation ? { rotation } : {}),
      });
    } else if (type === 'sphere') {
      const radius = clamp(finiteNumber(item.radius, 15), MIN_DIM_MM, MAX_DIM_MM / 2);
      const segments = Math.round(clamp(finiteNumber(item.segments, 18), 8, 32));
      parts.push({
        type: 'sphere',
        radius,
        segments,
        position,
        ...(rotation ? { rotation } : {}),
      });
    } else if (type === 'torus') {
      const majorRadius = clamp(finiteNumber(item.majorRadius, 15), 3, MAX_DIM_MM / 2);
      const minorRadius = clamp(
        finiteNumber(item.minorRadius, Math.min(4, majorRadius * 0.3)),
        1,
        Math.max(1, majorRadius - 1),
      );
      const radialSegments = Math.round(clamp(finiteNumber(item.radialSegments, 16), 8, 28));
      const tubularSegments = Math.round(clamp(finiteNumber(item.tubularSegments, 24), 8, 36));
      parts.push({
        type: 'torus',
        majorRadius,
        minorRadius,
        radialSegments,
        tubularSegments,
        position,
        ...(rotation ? { rotation } : {}),
      });
    } else if (type === 'wedge') {
      parts.push({
        type: 'wedge',
        width: clamp(finiteNumber(item.width, 40), MIN_DIM_MM, MAX_DIM_MM),
        depth: clamp(finiteNumber(item.depth, 40), MIN_DIM_MM, MAX_DIM_MM),
        height: clamp(finiteNumber(item.height, 40), MIN_DIM_MM, MAX_DIM_MM),
        position,
        ...(rotation ? { rotation } : {}),
      });
    }
  }

  if (parts.length === 0) {
    throw new Error('Design specification contained no valid 3D parts');
  }

  return {
    name: rawName.slice(0, 80),
    summary: rawSummary.slice(0, 320),
    parts,
  };
}

function makeTransform(position: Vec3, rotation?: Vec3): (v: Vec3) => Vec3 {
  const [tx, ty, tz] = position;
  if (!rotation) {
    return ([x, y, z]: Vec3): Vec3 => [x + tx, y + ty, z + tz];
  }
  const rad = Math.PI / 180;
  const rx = rotation[0] * rad;
  const ry = rotation[1] * rad;
  const rz = rotation[2] * rad;
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  // Intrinsic XYZ rotation followed by translation
  return ([x, y, z]: Vec3): Vec3 => {
    // Rotate X
    const y1 = y * cx - z * sx;
    const z1 = y * sx + z * cx;
    // Rotate Y
    const x2 = x * cy + z1 * sy;
    const z2 = -x * sy + z1 * cy;
    // Rotate Z
    const x3 = x2 * cz - y1 * sz;
    const y3 = x2 * sz + y1 * cz;
    return [x3 + tx, y3 + ty, z2 + tz];
  };
}

function pushTri(out: Triangle[], v0: Vec3, v1: Vec3, v2: Vec3): void {
  out.push({ v0, v1, v2 });
}

function pushQuad(out: Triangle[], a: Vec3, b: Vec3, c: Vec3, d: Vec3): void {
  out.push({ v0: a, v1: b, v2: c });
  out.push({ v0: a, v1: c, v2: d });
}

function buildBox(
  width: number,
  depth: number,
  height: number,
  xform: (v: Vec3) => Vec3,
): Triangle[] {
  const hx = width / 2;
  const hy = depth / 2;
  const hz = height / 2;
  const p = {
    nnn: xform([-hx, -hy, -hz]),
    pnn: xform([hx, -hy, -hz]),
    ppn: xform([hx, hy, -hz]),
    npn: xform([-hx, hy, -hz]),
    nnp: xform([-hx, -hy, hz]),
    pnp: xform([hx, -hy, hz]),
    ppp: xform([hx, hy, hz]),
    npp: xform([-hx, hy, hz]),
  };
  const tris: Triangle[] = [];
  // Top (+Z)
  pushQuad(tris, p.nnp, p.pnp, p.ppp, p.npp);
  // Bottom (-Z)
  pushQuad(tris, p.npn, p.ppn, p.pnn, p.nnn);
  // Front (-Y)
  pushQuad(tris, p.nnn, p.pnn, p.pnp, p.nnp);
  // Back (+Y)
  pushQuad(tris, p.ppn, p.npn, p.npp, p.ppp);
  // Right (+X)
  pushQuad(tris, p.pnn, p.ppn, p.ppp, p.pnp);
  // Left (-X)
  pushQuad(tris, p.npn, p.nnn, p.nnp, p.npp);
  return tris;
}

function buildWedge(
  width: number,
  depth: number,
  height: number,
  xform: (v: Vec3) => Vec3,
): Triangle[] {
  const hx = width / 2;
  const hy = depth / 2;
  const hz = height / 2;
  const bfl = xform([-hx, -hy, -hz]);
  const bfr = xform([hx, -hy, -hz]);
  const bbl = xform([-hx, hy, -hz]);
  const bbr = xform([hx, hy, -hz]);
  const tbl = xform([-hx, hy, hz]);
  const tbr = xform([hx, hy, hz]);

  const tris: Triangle[] = [];
  // Bottom (-Z)
  pushQuad(tris, bbl, bbr, bfr, bfl);
  // Back (+Y)
  pushQuad(tris, bbr, bbl, tbl, tbr);
  // Slope (-Y/+Z)
  pushQuad(tris, bfl, bfr, tbr, tbl);
  // Right (+X)
  pushTri(tris, bfr, bbr, tbr);
  // Left (-X)
  pushTri(tris, bbl, bfl, tbl);
  return tris;
}

function buildCylinder(
  radiusBottom: number,
  radiusTop: number,
  height: number,
  segments: number,
  xform: (v: Vec3) => Vec3,
): Triangle[] {
  const hz = height / 2;
  const n = Math.max(MIN_SEGMENTS, segments);
  const botRing: Vec3[] = [];
  const topRing: Vec3[] = [];
  for (let i = 0; i < n; i += 1) {
    const theta = (2 * Math.PI * i) / n;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    botRing.push(xform([radiusBottom * cos, radiusBottom * sin, -hz]));
    if (radiusTop > 0) {
      topRing.push(xform([radiusTop * cos, radiusTop * sin, hz]));
    }
  }
  const botCenter = xform([0, 0, -hz]);
  const topCenter = xform([0, 0, hz]);
  const tris: Triangle[] = [];

  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    const bi = botRing[i]!;
    const bj = botRing[j]!;
    // Bottom cap (-Z)
    pushTri(tris, botCenter, bj, bi);

    if (radiusTop > 0) {
      const ti = topRing[i]!;
      const tj = topRing[j]!;
      // Side quad
      pushQuad(tris, bi, bj, tj, ti);
      // Top cap (+Z)
      pushTri(tris, topCenter, ti, tj);
    } else {
      // Cone side triangle to apex
      pushTri(tris, bi, bj, topCenter);
    }
  }
  return tris;
}

function buildTube(
  outerRadius: number,
  innerRadius: number,
  height: number,
  segments: number,
  xform: (v: Vec3) => Vec3,
): Triangle[] {
  const hz = height / 2;
  const n = Math.max(MIN_SEGMENTS, segments);
  const ob: Vec3[] = [];
  const ot: Vec3[] = [];
  const ib: Vec3[] = [];
  const it: Vec3[] = [];

  for (let i = 0; i < n; i += 1) {
    const theta = (2 * Math.PI * i) / n;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    ob.push(xform([outerRadius * cos, outerRadius * sin, -hz]));
    ot.push(xform([outerRadius * cos, outerRadius * sin, hz]));
    ib.push(xform([innerRadius * cos, innerRadius * sin, -hz]));
    it.push(xform([innerRadius * cos, innerRadius * sin, hz]));
  }

  const tris: Triangle[] = [];
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    // Outer wall
    pushQuad(tris, ob[i]!, ob[j]!, ot[j]!, ot[i]!);
    // Inner wall (reversed)
    pushQuad(tris, ib[j]!, ib[i]!, it[i]!, it[j]!);
    // Top annulus (+Z)
    pushQuad(tris, it[i]!, ot[i]!, ot[j]!, it[j]!);
    // Bottom annulus (-Z)
    pushQuad(tris, ob[i]!, ib[i]!, ib[j]!, ob[j]!);
  }
  return tris;
}

function buildSphere(radius: number, segments: number, xform: (v: Vec3) => Vec3): Triangle[] {
  const slices = Math.max(8, segments);
  const stacks = Math.max(6, Math.round(slices * 0.75));
  const north = xform([0, 0, radius]);
  const south = xform([0, 0, -radius]);

  const rings: Vec3[][] = [];
  for (let s = 1; s < stacks; s += 1) {
    const phi = (Math.PI * s) / stacks;
    const z = radius * Math.cos(phi);
    const ringR = radius * Math.sin(phi);
    const ring: Vec3[] = [];
    for (let i = 0; i < slices; i += 1) {
      const theta = (2 * Math.PI * i) / slices;
      ring.push(xform([ringR * Math.cos(theta), ringR * Math.sin(theta), z]));
    }
    rings.push(ring);
  }

  const tris: Triangle[] = [];
  const firstRing = rings[0]!;
  const lastRing = rings[rings.length - 1]!;

  for (let i = 0; i < slices; i += 1) {
    const j = (i + 1) % slices;
    pushTri(tris, north, firstRing[i]!, firstRing[j]!);
    pushTri(tris, south, lastRing[j]!, lastRing[i]!);
  }

  for (let r = 0; r < rings.length - 1; r += 1) {
    const upper = rings[r]!;
    const lower = rings[r + 1]!;
    for (let i = 0; i < slices; i += 1) {
      const j = (i + 1) % slices;
      pushQuad(tris, lower[i]!, lower[j]!, upper[j]!, upper[i]!);
    }
  }
  return tris;
}

function buildTorus(
  majorRadius: number,
  minorRadius: number,
  radialSegments: number,
  tubularSegments: number,
  xform: (v: Vec3) => Vec3,
): Triangle[] {
  const uCount = Math.max(8, tubularSegments);
  const vCount = Math.max(8, radialSegments);
  const grid: Vec3[][] = [];

  for (let ui = 0; ui < uCount; ui += 1) {
    const u = (2 * Math.PI * ui) / uCount;
    const cosU = Math.cos(u);
    const sinU = Math.sin(u);
    const ring: Vec3[] = [];
    for (let vi = 0; vi < vCount; vi += 1) {
      const v = (2 * Math.PI * vi) / vCount;
      const r = majorRadius + minorRadius * Math.cos(v);
      ring.push(xform([r * cosU, r * sinU, minorRadius * Math.sin(v)]));
    }
    grid.push(ring);
  }

  const tris: Triangle[] = [];
  for (let ui = 0; ui < uCount; ui += 1) {
    const uj = (ui + 1) % uCount;
    for (let vi = 0; vi < vCount; vi += 1) {
      const vj = (vi + 1) % vCount;
      pushQuad(tris, grid[ui]![vi]!, grid[uj]![vi]!, grid[uj]![vj]!, grid[ui]![vj]!);
    }
  }
  return tris;
}

function compilePart(part: AiDesignPart): Triangle[] {
  const xform = makeTransform(part.position, part.rotation);
  switch (part.type) {
    case 'box':
      return buildBox(part.width, part.depth, part.height, xform);
    case 'wedge':
      return buildWedge(part.width, part.depth, part.height, xform);
    case 'cylinder':
      return buildCylinder(
        part.radiusBottom,
        part.radiusTop ?? part.radiusBottom,
        part.height,
        part.segments ?? 24,
        xform,
      );
    case 'tube':
      return buildTube(part.outerRadius, part.innerRadius, part.height, part.segments ?? 28, xform);
    case 'sphere':
      return buildSphere(part.radius, part.segments ?? 18, xform);
    case 'torus':
      return buildTorus(
        part.majorRadius,
        part.minorRadius,
        part.radialSegments ?? 16,
        part.tubularSegments ?? 24,
        xform,
      );
  }
}

/**
 * Compiles an AiDesignSpec into grounded, centered triangles in millimetres.
 * Optionally scales uniformly so the largest axis matches `targetSizeMm`.
 */
export function compileDesignToTriangles(spec: AiDesignSpec, targetSizeMm?: number): Triangle[] {
  const triangles: Triangle[] = [];
  for (const part of spec.parts) {
    triangles.push(...compilePart(part));
  }
  if (triangles.length === 0) {
    throw new Error('Compiled design has no triangles');
  }

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;

  for (const tri of triangles) {
    for (const v of [tri.v0, tri.v1, tri.v2]) {
      if (v[0] < minX) minX = v[0];
      if (v[0] > maxX) maxX = v[0];
      if (v[1] < minY) minY = v[1];
      if (v[1] > maxY) maxY = v[1];
      if (v[2] < minZ) minZ = v[2];
      if (v[2] > maxZ) maxZ = v[2];
    }
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const maxSpan = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);
  const scale =
    typeof targetSizeMm === 'number' && Number.isFinite(targetSizeMm) && targetSizeMm >= 10
      ? clamp(targetSizeMm, 10, 240) / maxSpan
      : 1;

  const adjust = ([x, y, z]: Vec3): Vec3 => [
    (x - cx) * scale,
    (y - cy) * scale,
    (z - minZ) * scale,
  ];

  return triangles.map((tri) => ({
    v0: adjust(tri.v0),
    v1: adjust(tri.v1),
    v2: adjust(tri.v2),
  }));
}

function computeNormal(v0: Vec3, v1: Vec3, v2: Vec3): Vec3 {
  const ax = v1[0] - v0[0];
  const ay = v1[1] - v0[1];
  const az = v1[2] - v0[2];
  const bx = v2[0] - v0[0];
  const by = v2[1] - v0[1];
  const bz = v2[2] - v0[2];
  const nx = ay * bz - az * by;
  const ny = az * bx - ax * bz;
  const nz = ax * by - ay * bx;
  const len = Math.hypot(nx, ny, nz);
  if (len === 0) return [0, 0, 0];
  return [nx / len, ny / len, nz / len];
}

/**
 * Encodes triangles into a compact standard binary STL byte array.
 * Works identically in Node, Deno, and React Native / browsers.
 */
export function encodeBinaryStl(
  triangles: readonly Triangle[],
  headerLabel = 'Forge AI 3D',
): Uint8Array {
  const totalBytes = 84 + triangles.length * 50;
  const buffer = new ArrayBuffer(totalBytes);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  const label = headerLabel.slice(0, 79);
  for (let i = 0; i < label.length; i += 1) {
    bytes[i] = label.charCodeAt(i) & 0x7f;
  }
  view.setUint32(80, triangles.length, true);

  let offset = 84;
  for (const tri of triangles) {
    const normal = computeNormal(tri.v0, tri.v1, tri.v2);
    view.setFloat32(offset, normal[0], true);
    view.setFloat32(offset + 4, normal[1], true);
    view.setFloat32(offset + 8, normal[2], true);

    view.setFloat32(offset + 12, tri.v0[0], true);
    view.setFloat32(offset + 16, tri.v0[1], true);
    view.setFloat32(offset + 20, tri.v0[2], true);

    view.setFloat32(offset + 24, tri.v1[0], true);
    view.setFloat32(offset + 28, tri.v1[1], true);
    view.setFloat32(offset + 32, tri.v1[2], true);

    view.setFloat32(offset + 36, tri.v2[0], true);
    view.setFloat32(offset + 40, tri.v2[1], true);
    view.setFloat32(offset + 44, tri.v2[2], true);

    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  return bytes;
}

export function slugifyModelName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || 'ai-model'}.stl`;
}
