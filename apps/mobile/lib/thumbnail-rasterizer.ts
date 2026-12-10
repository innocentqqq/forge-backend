import { fromByteArray } from 'base64-js';
import { paletteFor, type ThemeMode } from './theme';

const THUMB_SIZE = 112;
const MAX_RASTER_TRIANGLES = 30_000;

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean;
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return { r: 11, g: 87, b: 208 };
  return {
    r: (num >> 16) & 0xff,
    g: (num >> 8) & 0xff,
    b: num & 0xff,
  };
}

// Precomputed IEEE 802.3 CRC-32 table for PNG chunks.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array, start: number, length: number): number {
  let c = 0xffffffff;
  for (let i = start; i < start + length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    a = (a + bytes[i]!) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  out[4] = type.charCodeAt(0);
  out[5] = type.charCodeAt(1);
  out[6] = type.charCodeAt(2);
  out[7] = type.charCodeAt(3);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out, 4, 4 + data.length), false);
  return out;
}

/**
 * Encodes an RGBA pixel buffer into a standard PNG byte array using stored
 * (uncompressed) DEFLATE blocks — zero external libraries, works on iOS,
 * Android, and Web React Native `<Image>`.
 */
export function encodeRgbaToPng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const rowBytes = width * 4;
  const raw = new Uint8Array(height * (1 + rowBytes));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + rowBytes);
    raw[rowStart] = 0; // filter type 0 (None)
    raw.set(rgba.subarray(y * rowBytes, (y + 1) * rowBytes), rowStart + 1);
  }

  const maxBlock = 65535;
  const blockCount = Math.ceil(raw.length / maxBlock);
  const zlib = new Uint8Array(2 + raw.length + blockCount * 5 + 4);
  zlib[0] = 0x78;
  zlib[1] = 0x01;

  let srcPos = 0;
  let dstPos = 2;
  for (let b = 0; b < blockCount; b += 1) {
    const len = Math.min(maxBlock, raw.length - srcPos);
    const isFinal = b === blockCount - 1 ? 1 : 0;
    const nlen = ~len & 0xffff;
    zlib[dstPos] = isFinal;
    zlib[dstPos + 1] = len & 0xff;
    zlib[dstPos + 2] = (len >>> 8) & 0xff;
    zlib[dstPos + 3] = nlen & 0xff;
    zlib[dstPos + 4] = (nlen >>> 8) & 0xff;
    zlib.set(raw.subarray(srcPos, srcPos + len), dstPos + 5);
    srcPos += len;
    dstPos += 5 + len;
  }
  const adler = adler32(raw);
  const zView = new DataView(zlib.buffer);
  zView.setUint32(dstPos, adler, false);

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = makePngChunk('IHDR', ihdr);
  const idatChunk = makePngChunk('IDAT', zlib);
  const iendChunk = makePngChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(
    signature.length + ihdrChunk.length + idatChunk.length + iendChunk.length,
  );
  let offset = 0;
  for (const part of [signature, ihdrChunk, idatChunk, iendChunk]) {
    png.set(part, offset);
    offset += part.length;
  }
  return png;
}

/**
 * Software-rasterizes flat XYZ triangle positions into a crisp Z-up isometric
 * shaded PNG data URI (no WebGL context required, safe for long lists).
 */
export function renderPositionsToThumbnailDataUri(
  positions: ArrayLike<number>,
  indices: ArrayLike<number> | null = null,
  mode: ThemeMode = 'light',
  size = THUMB_SIZE,
): string {
  const palette = paletteFor(mode);
  const bg = hexToRgb(palette.surfaceSubtle);
  const baseColor = hexToRgb(palette.accent);

  const rgba = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i += 1) {
    const p = i * 4;
    rgba[p] = bg.r;
    rgba[p + 1] = bg.g;
    rgba[p + 2] = bg.b;
    rgba[p + 3] = 255;
  }

  const vertexCount = Math.floor(positions.length / 3);
  if (vertexCount < 3) {
    return `data:image/png;base64,${fromByteArray(encodeRgbaToPng(size, size, rgba))}`;
  }

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;

  for (let i = 0; i < vertexCount; i += 1) {
    const x = positions[i * 3]!;
    const y = positions[i * 3 + 1]!;
    const z = positions[i * 3 + 2]!;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;

  const yaw = (38 * Math.PI) / 180;
  const pitch = (26 * Math.PI) / 180;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  const project = (x: number, y: number, z: number): [number, number, number] => {
    const dx = x - cx;
    const dy = y - cy;
    const dz = z - cz;
    const rx = dx * cosY - dy * sinY;
    const ry = dx * sinY + dy * cosY;
    const vx = rx;
    const vy = dz * cosP + ry * sinP;
    const vz = -ry * cosP + dz * sinP;
    return [vx, vy, vz];
  };

  let minVx = Number.POSITIVE_INFINITY;
  let maxVx = Number.NEGATIVE_INFINITY;
  let minVy = Number.POSITIVE_INFINITY;
  let maxVy = Number.NEGATIVE_INFINITY;
  for (const x of [minX, maxX]) {
    for (const y of [minY, maxY]) {
      for (const z of [minZ, maxZ]) {
        const [vx, vy] = project(x, y, z);
        if (vx < minVx) minVx = vx;
        if (vx > maxVx) maxVx = vx;
        if (vy < minVy) minVy = vy;
        if (vy > maxVy) maxVy = vy;
      }
    }
  }
  const spanX = Math.max(maxVx - minVx, 1e-4);
  const spanY = Math.max(maxVy - minVy, 1e-4);
  const midVx = (minVx + maxVx) / 2;
  const midVy = (minVy + maxVy) / 2;
  const scale = (size * 0.78) / Math.max(spanX, spanY);
  const half = size / 2;

  const zBuffer = new Float32Array(size * size);
  zBuffer.fill(Number.NEGATIVE_INFINITY);

  const l1Len = Math.hypot(-0.45, 0.72, 0.53);
  const l1x = -0.45 / l1Len;
  const l1y = 0.72 / l1Len;
  const l1z = 0.53 / l1Len;

  const l2Len = Math.hypot(0.6, -0.25, 0.75);
  const l2x = 0.6 / l2Len;
  const l2y = -0.25 / l2Len;
  const l2z = 0.75 / l2Len;

  const totalTriangles = Math.floor((indices ? indices.length : vertexCount) / 3);
  const stride = Math.max(1, Math.ceil(totalTriangles / MAX_RASTER_TRIANGLES));

  for (let t = 0; t < totalTriangles; t += stride) {
    const base = t * 3;
    const i0 = (indices ? indices[base]! : base) * 3;
    const i1 = (indices ? indices[base + 1]! : base + 1) * 3;
    const i2 = (indices ? indices[base + 2]! : base + 2) * 3;

    const [ax, ay, az] = project(positions[i0]!, positions[i0 + 1]!, positions[i0 + 2]!);
    const [bx, by, bz] = project(positions[i1]!, positions[i1 + 1]!, positions[i1 + 2]!);
    const [cxv, cyv, czv] = project(positions[i2]!, positions[i2 + 1]!, positions[i2 + 2]!);

    const e1x = bx - ax;
    const e1y = by - ay;
    const e1z = bz - az;
    const e2x = cxv - ax;
    const e2y = cyv - ay;
    const e2z = czv - az;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const nLen = Math.hypot(nx, ny, nz);
    if (nLen < 1e-8) continue;
    nx /= nLen;
    ny /= nLen;
    nz /= nLen;
    if (nz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }

    const diff1 = Math.max(0, nx * l1x + ny * l1y + nz * l1z);
    const diff2 = Math.max(0, nx * l2x + ny * l2y + nz * l2z);
    const shade = Math.min(1.22, 0.34 + diff1 * 0.62 + diff2 * 0.28);

    const spec = Math.pow(Math.max(0, nz), 10) * 18;
    const r = Math.min(255, Math.round(baseColor.r * shade + spec));
    const g = Math.min(255, Math.round(baseColor.g * shade + spec));
    const b = Math.min(255, Math.round(baseColor.b * shade + spec));

    const sx0 = (ax - midVx) * scale + half;
    const sy0 = half - (ay - midVy) * scale;
    const sx1 = (bx - midVx) * scale + half;
    const sy1 = half - (by - midVy) * scale;
    const sx2 = (cxv - midVx) * scale + half;
    const sy2 = half - (cyv - midVy) * scale;

    const area = (sx1 - sx0) * (sy2 - sy0) - (sy1 - sy0) * (sx2 - sx0);
    if (Math.abs(area) < 0.05) continue;

    const bMinX = Math.max(0, Math.floor(Math.min(sx0, sx1, sx2)));
    const bMaxX = Math.min(size - 1, Math.ceil(Math.max(sx0, sx1, sx2)));
    const bMinY = Math.max(0, Math.floor(Math.min(sy0, sy1, sy2)));
    const bMaxY = Math.min(size - 1, Math.ceil(Math.max(sy0, sy1, sy2)));
    const invArea = 1 / area;

    for (let py = bMinY; py <= bMaxY; py += 1) {
      const y = py + 0.5;
      for (let px = bMinX; px <= bMaxX; px += 1) {
        const x = px + 0.5;
        const wc = ((sx1 - sx0) * (y - sy0) - (sy1 - sy0) * (x - sx0)) * invArea;
        if (wc < -1e-4) continue;
        const wa = ((sx2 - sx1) * (y - sy1) - (sy2 - sy1) * (x - sx1)) * invArea;
        if (wa < -1e-4) continue;
        const wb = 1 - wc - wa;
        if (wb < -1e-4) continue;

        const z = wa * az + wb * bz + wc * czv;
        const idx = py * size + px;
        if (z > zBuffer[idx]!) {
          zBuffer[idx] = z;
          const p = idx * 4;
          rgba[p] = r;
          rgba[p + 1] = g;
          rgba[p + 2] = b;
          rgba[p + 3] = 255;
        }
      }
    }
  }

  return `data:image/png;base64,${fromByteArray(encodeRgbaToPng(size, size, rgba))}`;
}
