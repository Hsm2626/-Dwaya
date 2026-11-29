// Synthetic medicine-box photos for testing "Show me the box" without real photos.
// Each design is a flat box (base colour, a coloured band, dark "text" lines, a small logo)
// photographed on a table, with changes of light, noise, position, size and rotation.
import { decode, encode } from 'jpeg-js';

import { SOURCE_SIZE } from '../src/lib/fingerprint';

type RGB = [number, number, number];
export interface Design {
  base: RGB;
  band: RGB;
  bandAt: 'top' | 'bottom' | 'left' | 'middle';
  ink: RGB;
  logo: RGB;
}

export const DESIGNS: Record<string, Design> = {
  A: { base: [245, 245, 240], band: [245, 190, 30], bandAt: 'top', ink: [60, 60, 70], logo: [210, 40, 40] },
  B: { base: [170, 210, 240], band: [20, 60, 140], bandAt: 'bottom', ink: [250, 250, 250], logo: [250, 250, 250] },
  C: { base: [248, 248, 248], band: [30, 150, 80], bandAt: 'left', ink: [20, 20, 20], logo: [30, 150, 80] },
  D: { base: [200, 30, 40], band: [250, 250, 250], bandAt: 'middle', ink: [250, 250, 250], logo: [40, 40, 40] },
  E: { base: [245, 245, 240], band: [235, 120, 40], bandAt: 'bottom', ink: [30, 60, 120], logo: [235, 120, 40] },
};
export const UNKNOWN: Design = { base: [120, 60, 150], band: [240, 150, 200], bandAt: 'top', ink: [255, 255, 255], logo: [255, 220, 0] };

export interface Shot {
  brightness?: number; // 1 = normal
  warm?: boolean; // yellowish indoor light
  noise?: number; // max +/- per channel
  fill?: number; // share of the photo covered by the box (0.6 to 0.95)
  dx?: number; // shift of the box centre, share of width
  dy?: number;
  rotate?: 0 | 90 | 180 | 270;
  seed?: number;
}

const W = 240;
const H = 320; // portrait phone photo

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Full-size RGBA photo of a box on a table. */
export function photo(d: Design, shot: Shot = {}): { data: Uint8Array; w: number; h: number } {
  const { brightness = 1, warm = false, noise = 0, fill = 0.85, dx = 0, dy = 0, seed = 7 } = shot;
  const rand = rng(seed);
  const data = new Uint8Array(W * H * 4);
  const bw = Math.round(W * fill);
  const bh = Math.round(H * fill * 0.8);
  const x0 = Math.round((W - bw) / 2 + dx * W);
  const y0 = Math.round((H - bh) / 2 + dy * H);
  const table: RGB = [150, 120, 90];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let c: RGB = table;
      const u = (x - x0) / bw;
      const v = (y - y0) / bh;
      if (u >= 0 && u < 1 && v >= 0 && v < 1) {
        c = d.base;
        const inBand =
          (d.bandAt === 'top' && v < 0.3) || (d.bandAt === 'bottom' && v > 0.7) || (d.bandAt === 'left' && u < 0.25) || (d.bandAt === 'middle' && v > 0.4 && v < 0.6);
        if (inBand) c = d.band;
        const textLine = u > 0.3 && u < 0.85 && ((v > 0.42 && v < 0.47) || (v > 0.52 && v < 0.55) || (v > 0.6 && v < 0.63));
        if (textLine && !inBand) c = d.ink;
        const lx = u - 0.15;
        const ly = v - 0.82;
        if (lx * lx + ly * ly < 0.006) c = d.logo;
      }
      let [r, g, b] = c;
      r *= brightness;
      g *= brightness;
      b *= brightness;
      if (warm) {
        r *= 1.06;
        b *= 0.85;
      }
      if (noise) {
        r += (rand() * 2 - 1) * noise;
        g += (rand() * 2 - 1) * noise;
        b += (rand() * 2 - 1) * noise;
      }
      const i = (y * W + x) * 4;
      data[i] = Math.max(0, Math.min(255, r));
      data[i + 1] = Math.max(0, Math.min(255, g));
      data[i + 2] = Math.max(0, Math.min(255, b));
      data[i + 3] = 255;
    }
  }
  let img = { data, w: W, h: H };
  for (let r = 0; r < (shot.rotate ?? 0) / 90; r++) img = rot(img);
  return img;
}

function rot(src: { data: Uint8Array; w: number; h: number }) {
  const out = new Uint8Array(src.data.length);
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const s = (y * src.w + x) * 4;
      const d = (x * src.h + (src.h - 1 - y)) * 4;
      out.set(src.data.subarray(s, s + 4), d);
    }
  return { data: out, w: src.h, h: src.w };
}

/** What the phone does: keep the central square, shrink to 40 x 40 (area average), save as JPEG, decode again. */
export function throughPhonePipeline(photoIn: { data: Uint8Array; w: number; h: number }) {
  const side = Math.min(photoIn.w, photoIn.h);
  const ox = Math.floor((photoIn.w - side) / 2);
  const oy = Math.floor((photoIn.h - side) / 2);
  const sq = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) sq.set(photoIn.data.subarray(((oy + y) * photoIn.w + ox) * 4, ((oy + y) * photoIn.w + ox + side) * 4), y * side * 4);
  const img = { data: sq, w: side, h: side };
  const n = SOURCE_SIZE;
  const small = new Uint8Array(n * n * 4);
  for (let gy = 0; gy < n; gy++)
    for (let gx = 0; gx < n; gx++) {
      const xa = Math.floor((gx * img.w) / n), xb = Math.floor(((gx + 1) * img.w) / n);
      const ya = Math.floor((gy * img.h) / n), yb = Math.floor(((gy + 1) * img.h) / n);
      const acc = [0, 0, 0];
      let k = 0;
      for (let y = ya; y < yb; y++)
        for (let x = xa; x < xb; x++) {
          const i = (y * img.w + x) * 4;
          acc[0] += img.data[i];
          acc[1] += img.data[i + 1];
          acc[2] += img.data[i + 2];
          k++;
        }
      const o = (gy * n + gx) * 4;
      small[o] = acc[0] / k;
      small[o + 1] = acc[1] / k;
      small[o + 2] = acc[2] / k;
      small[o + 3] = 255;
    }
  const jpg = encode({ data: small, width: n, height: n }, 90);
  const back = decode(jpg.data, { useTArray: true, formatAsRGBA: true });
  return { data: back.data, w: back.width, h: back.height, jpeg: jpg.data };
}
