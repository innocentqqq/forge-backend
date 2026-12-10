import { fromByteArray } from 'base64-js';
import type {
  AiDesignPart,
  AiDesignSpec,
  GenerateModelInput,
} from './marketplace-types';

type Vec3 = [number, number, number];
interface Tri {
  v0: Vec3;
  v1: Vec3;
  v2: Vec3;
}

function pushQuad(out: Tri[], a: Vec3, b: Vec3, c: Vec3, d: Vec3) {
  out.push({ v0: a, v1: b, v2: c }, { v0: a, v1: c, v2: d });
}

function boxTris(w: number, d: number, h: number, pos: Vec3): Tri[] {
  const [tx, ty, tz] = pos;
  const hx = w / 2;
  const hy = d / 2;
  const hz = h / 2;
  const v = (x: number, y: number, z: number): Vec3 => [x + tx, y + ty, z + tz];
  const nnn = v(-hx, -hy, -hz);
  const pnn = v(hx, -hy, -hz);
  const ppn = v(hx, hy, -hz);
  const npn = v(-hx, hy, -hz);
  const nnp = v(-hx, -hy, hz);
  const pnp = v(hx, -hy, hz);
  const ppp = v(hx, hy, hz);
  const npp = v(-hx, hy, hz);
  const out: Tri[] = [];
  pushQuad(out, nnp, pnp, ppp, npp);
  pushQuad(out, npn, ppn, pnn, nnn);
  pushQuad(out, nnn, pnn, pnp, nnp);
  pushQuad(out, ppn, npn, npp, ppp);
  pushQuad(out, pnn, ppn, ppp, pnp);
  pushQuad(out, npn, nnn, nnp, npp);
  return out;
}

function wedgeTris(w: number, d: number, h: number, pos: Vec3): Tri[] {
  const [tx, ty, tz] = pos;
  const hx = w / 2;
  const hy = d / 2;
  const hz = h / 2;
  const v = (x: number, y: number, z: number): Vec3 => [x + tx, y + ty, z + tz];
  const bfl = v(-hx, -hy, -hz);
  const bfr = v(hx, -hy, -hz);
  const bbl = v(-hx, hy, -hz);
  const bbr = v(hx, hy, -hz);
  const tbl = v(-hx, hy, hz);
  const tbr = v(hx, hy, hz);
  const out: Tri[] = [];
  pushQuad(out, bbl, bbr, bfr, bfl);
  pushQuad(out, bbr, bbl, tbl, tbr);
  pushQuad(out, bfl, bfr, tbr, tbl);
  out.push({ v0: bfr, v1: bbr, v2: tbr }, { v0: bbl, v1: bfl, v2: tbl });
  return out;
}

function cylinderTris(rb: number, rt: number, h: number, segs: number, pos: Vec3): Tri[] {
  const [tx, ty, tz] = pos;
  const hz = h / 2;
  const n = Math.max(3, segs);
  const bot: Vec3[] = [];
  const top: Vec3[] = [];
  for (let i = 0; i < n; i += 1) {
    const t = (2 * Math.PI * i) / n;
    bot.push([rb * Math.cos(t) + tx, rb * Math.sin(t) + ty, -hz + tz]);
    if (rt > 0) top.push([rt * Math.cos(t) + tx, rt * Math.sin(t) + ty, hz + tz]);
  }
  const bc: Vec3 = [tx, ty, -hz + tz];
  const tc: Vec3 = [tx, ty, hz + tz];
  const out: Tri[] = [];
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    out.push({ v0: bc, v1: bot[j]!, v2: bot[i]! });
    if (rt > 0) {
      pushQuad(out, bot[i]!, bot[j]!, top[j]!, top[i]!);
      out.push({ v0: tc, v1: top[i]!, v2: top[j]! });
    } else {
      out.push({ v0: bot[i]!, v1: bot[j]!, v2: tc });
    }
  }
  return out;
}

function tubeTris(ro: number, ri: number, h: number, segs: number, pos: Vec3): Tri[] {
  const [tx, ty, tz] = pos;
  const hz = h / 2;
  const n = Math.max(3, segs);
  const ob: Vec3[] = [];
  const ot: Vec3[] = [];
  const ib: Vec3[] = [];
  const it: Vec3[] = [];
  for (let i = 0; i < n; i += 1) {
    const t = (2 * Math.PI * i) / n;
    const c = Math.cos(t);
    const s = Math.sin(t);
    ob.push([ro * c + tx, ro * s + ty, -hz + tz]);
    ot.push([ro * c + tx, ro * s + ty, hz + tz]);
    ib.push([ri * c + tx, ri * s + ty, -hz + tz]);
    it.push([ri * c + tx, ri * s + ty, hz + tz]);
  }
  const out: Tri[] = [];
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    pushQuad(out, ob[i]!, ob[j]!, ot[j]!, ot[i]!);
    pushQuad(out, ib[j]!, ib[i]!, it[i]!, it[j]!);
    pushQuad(out, it[i]!, ot[i]!, ot[j]!, it[j]!);
    pushQuad(out, ob[i]!, ib[i]!, ib[j]!, ob[j]!);
  }
  return out;
}

function encodeStl(tris: Tri[]): Uint8Array {
  const buf = new ArrayBuffer(84 + tris.length * 50);
  const view = new DataView(buf);
  view.setUint32(80, tris.length, true);
  let off = 84;
  for (const { v0, v1, v2 } of tris) {
    const ax = v1[0] - v0[0];
    const ay = v1[1] - v0[1];
    const az = v1[2] - v0[2];
    const bx = v2[0] - v0[0];
    const by = v2[1] - v0[1];
    const bz = v2[2] - v0[2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    view.setFloat32(off, nx / len, true);
    view.setFloat32(off + 4, ny / len, true);
    view.setFloat32(off + 8, nz / len, true);
    view.setFloat32(off + 12, v0[0], true);
    view.setFloat32(off + 16, v0[1], true);
    view.setFloat32(off + 20, v0[2], true);
    view.setFloat32(off + 24, v1[0], true);
    view.setFloat32(off + 28, v1[1], true);
    view.setFloat32(off + 32, v1[2], true);
    view.setFloat32(off + 36, v2[0], true);
    view.setFloat32(off + 40, v2[1], true);
    view.setFloat32(off + 44, v2[2], true);
    off += 50;
  }
  return new Uint8Array(buf);
}

function buildMockDesign(input: GenerateModelInput): AiDesignSpec {
  const lower = input.prompt.toLowerCase();
  if (input.previousSpec) {
    const factorZ = /taller|higher/.test(lower) ? 1.25 : /shorter|lower/.test(lower) ? 0.8 : 1;
    const factorXY = /wider|bigger|larger/.test(lower)
      ? 1.2
      : /smaller|narrower/.test(lower)
        ? 0.85
        : 1;
    const parts: AiDesignPart[] = input.previousSpec.parts.map((part) => {
      const pos: Vec3 = [
        part.position[0] * factorXY,
        part.position[1] * factorXY,
        part.position[2] * factorZ,
      ];
      if (part.type === 'box' || part.type === 'wedge') {
        return {
          ...part,
          width: part.width * factorXY,
          depth: part.depth * factorXY,
          height: part.height * factorZ,
          position: pos,
        };
      }
      if (part.type === 'tube') {
        return {
          ...part,
          outerRadius: part.outerRadius * factorXY,
          innerRadius: part.innerRadius * factorXY,
          height: part.height * factorZ,
          position: pos,
        };
      }
      if (part.type === 'cylinder') {
        return {
          ...part,
          radiusBottom: part.radiusBottom * factorXY,
          radiusTop: (part.radiusTop ?? part.radiusBottom) * factorXY,
          height: part.height * factorZ,
          position: pos,
        };
      }
      return { ...part, position: pos };
    });
    return {
      name: input.previousSpec.name,
      summary: `Refined ${input.previousSpec.name} in mock mode.`,
      parts,
    };
  }

  if (/phone|stand|tablet|dock/.test(lower)) {
    return {
      name: 'Angled Phone Stand',
      summary: 'Ergonomic desk phone stand with a flat base, angled backrest, and front lip.',
      parts: [
        { type: 'box', width: 76, depth: 82, height: 6, position: [0, 0, 3] },
        { type: 'box', width: 76, depth: 8, height: 15, position: [0, -37, 12.5] },
        { type: 'wedge', width: 76, depth: 46, height: 84, position: [0, 16, 47] },
      ],
    };
  }
  if (/pen|cup|mug|vase|planter|holder/.test(lower)) {
    const segs = /hex/.test(lower) ? 6 : 28;
    return {
      name: segs === 6 ? 'Hexagonal Pen Holder' : 'Desk Organizer Cup',
      summary: 'Hollow printable desk cup with 5 mm walls and a solid base.',
      parts: [
        { type: 'cylinder', radiusBottom: 38, radiusTop: 38, height: 5, segments: segs, position: [0, 0, 2.5] },
        { type: 'tube', outerRadius: 38, innerRadius: 33, height: 90, segments: segs, position: [0, 0, 49] },
      ],
    };
  }
  if (/coaster/.test(lower)) {
    return {
      name: 'Rimmed Drink Coaster',
      summary: '94 mm printable drink coaster with raised drip rim.',
      parts: [
        { type: 'cylinder', radiusBottom: 47, radiusTop: 47, height: 4, segments: 32, position: [0, 0, 2] },
        { type: 'tube', outerRadius: 47, innerRadius: 42, height: 4, segments: 32, position: [0, 0, 5.5] },
      ],
    };
  }
  return {
    name: 'Desk Storage Tray',
    summary: 'Open-top printable storage tray with 4 mm walls.',
    parts: [
      { type: 'box', width: 96, depth: 68, height: 4, position: [0, 0, 2] },
      { type: 'box', width: 96, depth: 4, height: 32, position: [0, -32, 19] },
      { type: 'box', width: 96, depth: 4, height: 32, position: [0, 32, 19] },
      { type: 'box', width: 4, depth: 62, height: 32, position: [-46, 0, 19] },
      { type: 'box', width: 4, depth: 62, height: 32, position: [46, 0, 19] },
    ],
  };
}

export function generateMockAiStl(input: GenerateModelInput) {
  const design = buildMockDesign(input);
  const tris: Tri[] = [];
  for (const part of design.parts) {
    if (part.type === 'box') {
      tris.push(...boxTris(part.width, part.depth, part.height, part.position));
    } else if (part.type === 'wedge') {
      tris.push(...wedgeTris(part.width, part.depth, part.height, part.position));
    } else if (part.type === 'cylinder') {
      tris.push(
        ...cylinderTris(
          part.radiusBottom,
          part.radiusTop ?? part.radiusBottom,
          part.height,
          part.segments ?? 24,
          part.position,
        ),
      );
    } else if (part.type === 'tube') {
      tris.push(
        ...tubeTris(
          part.outerRadius,
          part.innerRadius,
          part.height,
          part.segments ?? 28,
          part.position,
        ),
      );
    }
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let volMm3 = 0;

  for (const { v0, v1, v2 } of tris) {
    for (const v of [v0, v1, v2]) {
      minX = Math.min(minX, v[0]);
      maxX = Math.max(maxX, v[0]);
      minY = Math.min(minY, v[1]);
      maxY = Math.max(maxY, v[1]);
      minZ = Math.min(minZ, v[2]);
      maxZ = Math.max(maxZ, v[2]);
    }
  }

  const maxSpan = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);
  const scale = input.targetSizeMm ? input.targetSizeMm / maxSpan : 1;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const adjusted = tris.map(({ v0, v1, v2 }) => {
    const fix = (p: Vec3): Vec3 => [(p[0] - cx) * scale, (p[1] - cy) * scale, (p[2] - minZ) * scale];
    const a = fix(v0);
    const b = fix(v1);
    const c = fix(v2);
    const crossX = b[1] * c[2] - b[2] * c[1];
    const crossY = b[2] * c[0] - b[0] * c[2];
    const crossZ = b[0] * c[1] - b[1] * c[0];
    volMm3 += (a[0] * crossX + a[1] * crossY + a[2] * crossZ) / 6;
    return { v0: a, v1: b, v2: c };
  });

  const stlBytes = encodeStl(adjusted);
  const slug = design.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return {
    design,
    fileName: `${slug || 'ai-model'}.stl`,
    sizeBytes: stlBytes.byteLength,
    triangleCount: adjusted.length,
    boundingBox: {
      x: Number(((maxX - minX) * scale).toFixed(1)),
      y: Number(((maxY - minY) * scale).toFixed(1)),
      z: Number(((maxZ - minZ) * scale).toFixed(1)),
    },
    volumeCm3: Number((Math.abs(volMm3) / 1000).toFixed(2)),
    viewUrl: `data:model/stl;base64,${fromByteArray(stlBytes)}`,
  };
}
