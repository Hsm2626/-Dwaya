/**
 * "Show me the box": recognise which of the patient's medicine boxes is in a photo, offline.
 *
 * Each photo becomes a small visual fingerprint:
 *   1. The photo is reduced to 40 x 40 pixels and the central 65% (26 x 26) is kept, so the table or
 *      the hand around the box counts less. Then the light is corrected (normaliseLight).
 *   2. Colour histogram: what share of the box is red, yellow, blue, white... (27 bins). It does not
 *      care where the colours are, so it tolerates rotation and the box not being centred.
 *   3. Difference hash (dHash): the grey image is shrunk to 9 x 8 and each pixel is compared with its
 *      right neighbour, giving 64 bits that describe the layout (bands, logo, text block). The query
 *      photo is hashed in 4 rotations, so a box held sideways or upside down still matches.
 *
 * Matching compares the photo with the fingerprints of the patient's own boxes only (usually 2 to 6),
 * so it is a nearest-neighbour choice among a few candidates, not open-world object recognition.
 * It answers "match" only when the closest box is close enough AND clearly closer than the second one.
 */
import type { Fingerprint } from '../types';

/** Size the photo is reduced to before cropping (the platform code resizes to this). */
export const SOURCE_SIZE = 40;
/** Share of the photo kept around the centre. Chosen by measurement (tests/box-check.test.ts). */
const CROP = 0.7;
export const HIST_BINS = 27;

/** Weights and thresholds of the decision. Distances are between 0 (identical) and 1. */
export const MATCH = {
  colourWeight: 0.65,
  hashWeight: 0.35,
  /** At or below: the box is recognised (if the margin is also met). */
  accept: 0.3,
  /** The second-closest box must be at least this much further away. */
  margin: 0.1,
  /** At or above: the photo is not any of the patient's boxes. */
  reject: 0.45,
};

export interface QueryFingerprint extends Fingerprint {
  /** dHash of the photo rotated by 0, 90, 180 and 270 degrees. */
  rotations: string[];
}

interface Pixels {
  data: ArrayLike<number>; // RGBA
  w: number;
  h: number;
}

function centerCrop(src: Pixels, keep: number): Pixels {
  const cw = Math.max(1, Math.round(src.w * keep));
  const ch = Math.max(1, Math.round(src.h * keep));
  const x0 = Math.floor((src.w - cw) / 2);
  const y0 = Math.floor((src.h - ch) / 2);
  const out = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const s = ((y0 + y) * src.w + (x0 + x)) * 4;
      const d = (y * cw + x) * 4;
      out[d] = src.data[s];
      out[d + 1] = src.data[s + 1];
      out[d + 2] = src.data[s + 2];
      out[d + 3] = 255;
    }
  }
  return { data: out, w: cw, h: ch };
}

/** Rotates by 90 degrees clockwise. */
export function rotate90(src: Pixels): Pixels {
  const out = new Uint8Array(src.w * src.h * 4);
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const s = (y * src.w + x) * 4;
      const nx = src.h - 1 - y;
      const ny = x;
      const d = (ny * src.h + nx) * 4;
      out[d] = src.data[s];
      out[d + 1] = src.data[s + 1];
      out[d + 2] = src.data[s + 2];
      out[d + 3] = 255;
    }
  }
  return { data: out, w: src.h, h: src.w };
}

/** Average brightness of each cell of a gw x gh grid laid over the image. */
function greyGrid(src: Pixels, gw: number, gh: number): number[] {
  const grid: number[] = [];
  for (let gy = 0; gy < gh; gy++) {
    const y0 = Math.floor((gy * src.h) / gh);
    const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * src.h) / gh));
    for (let gx = 0; gx < gw; gx++) {
      const x0 = Math.floor((gx * src.w) / gw);
      const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * src.w) / gw));
      let sum = 0;
      let n = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * src.w + x) * 4;
          sum += 0.299 * src.data[i] + 0.587 * src.data[i + 1] + 0.114 * src.data[i + 2];
          n++;
        }
      }
      grid.push(sum / n);
    }
  }
  return grid;
}

/** 64-bit difference hash as 16 hex characters. */
export function dhash(src: Pixels): string {
  const g = greyGrid(src, 9, 8);
  let hex = '';
  for (let row = 0; row < 8; row++) {
    let byte = 0;
    for (let col = 0; col < 8; col++) {
      byte = (byte << 1) | (g[row * 9 + col] > g[row * 9 + col + 1] ? 1 : 0);
    }
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === rn) h = 60 * (((gn - bn) / d + 6) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / d + 2);
    else h = 60 * ((rn - gn) / d + 4);
  }
  return [h, max === 0 ? 0 : d / max, max];
}

/**
 * Light correction ("white patch"): each colour channel is scaled so that its brightest 3% of pixels
 * reach full brightness. A dim room, a bright window or yellow indoor light then give the same colours.
 */
export function normaliseLight(src: Pixels): Pixels {
  const n = src.w * src.h;
  const top: number[] = [];
  for (let c = 0; c < 3; c++) {
    const values = new Array<number>(n);
    for (let i = 0; i < n; i++) values[i] = src.data[i * 4 + c];
    values.sort((a, b) => a - b);
    top.push(Math.max(48, values[Math.floor(n * 0.97)]));
  }
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.min(255, Math.round((src.data[i * 4 + c] * 255) / top[c]));
    out[i * 4 + 3] = 255;
  }
  return { data: out, w: src.w, h: src.h };
}

/** Linear ramp from 0 (at or below lo) to 1 (at or above hi). */
const ramp = (x: number, lo: number, hi: number) => (x <= lo ? 0 : x >= hi ? 1 : (x - lo) / (hi - lo));

/**
 * 24 colour bins (12 hues of 30 degrees x dark/bright) + black, grey, white. Every border is soft:
 * a pixel near the edge of two bins is shared between them, so a small change of light or angle
 * moves the histogram a little instead of making whole areas jump to another bin.
 */
export function colourHistogram(src: Pixels): number[] {
  const hist = new Array<number>(HIST_BINS).fill(0);
  const n = src.w * src.h;
  for (let i = 0; i < n; i++) {
    const [h, s, v] = rgbToHsv(src.data[i * 4], src.data[i * 4 + 1], src.data[i * 4 + 2]);
    const black = 1 - ramp(v, 0.12, 0.28);
    const colourful = (1 - black) * ramp(s, 0.12, 0.32);
    const grey = 1 - black - colourful;
    const bright = ramp(v, 0.45, 0.75);
    hist[24] += black;
    hist[25] += grey * (1 - bright);
    hist[26] += grey * bright;
    if (colourful > 0) {
      const pos = h / 30 - 0.5; // bin centres at 15, 45, 75... degrees
      const lo = Math.floor(pos);
      const w = pos - lo;
      const a = ((lo % 12) + 12) % 12;
      const b = (a + 1) % 12;
      hist[a * 2] += colourful * (1 - w) * (1 - bright);
      hist[a * 2 + 1] += colourful * (1 - w) * bright;
      hist[b * 2] += colourful * w * (1 - bright);
      hist[b * 2 + 1] += colourful * w * bright;
    }
  }
  return hist.map((c) => c / n);
}

export function fingerprintFromPixels(data: ArrayLike<number>, w: number, h: number): QueryFingerprint {
  let px = centerCrop({ data, w, h }, CROP);
  const hist = colourHistogram(normaliseLight(px));
  const rotations: string[] = [];
  for (let r = 0; r < 4; r++) {
    rotations.push(dhash(px));
    px = rotate90(px);
  }
  return { dhash: rotations[0], hist, rotations };
}

const POPCOUNT = Array.from({ length: 16 }, (_, i) => (i & 1) + ((i >> 1) & 1) + ((i >> 2) & 1) + ((i >> 3) & 1));

/** Number of different bits between two 16-character hex hashes. */
export function hamming(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < 16; i++) d += POPCOUNT[parseInt(a[i], 16) ^ parseInt(b[i], 16)];
  return d;
}

/** 0 when both boxes have exactly the same colours, 1 when they share none (1 - histogram intersection). */
export function colourDistance(a: number[], b: number[]): number {
  let shared = 0;
  for (let i = 0; i < a.length; i++) shared += Math.min(a[i], b[i]);
  return Math.max(0, 1 - shared);
}

export function boxDistance(query: QueryFingerprint, ref: Fingerprint): number {
  const hash = Math.min(...query.rotations.map((r) => hamming(r, ref.dhash))) / 64;
  return MATCH.colourWeight * colourDistance(query.hist, ref.hist) + MATCH.hashWeight * hash;
}

export interface Candidate {
  medicineId: string;
  distance: number;
}

export interface MatchResult {
  kind: 'match' | 'unsure' | 'none';
  /** Closest box first. One entry per medicine (its closest photo). */
  ranking: Candidate[];
}

export function matchBox(query: QueryFingerprint, refs: { medicineId: string; fp: Fingerprint }[]): MatchResult {
  const best = new Map<string, number>();
  for (const r of refs) {
    const d = boxDistance(query, r.fp);
    if (!best.has(r.medicineId) || d < best.get(r.medicineId)!) best.set(r.medicineId, d);
  }
  const ranking = [...best.entries()].map(([medicineId, distance]) => ({ medicineId, distance })).sort((a, b) => a.distance - b.distance);
  if (!ranking.length || ranking[0].distance >= MATCH.reject) return { kind: 'none', ranking };
  const clearWinner = ranking.length < 2 || ranking[1].distance - ranking[0].distance >= MATCH.margin;
  if (ranking[0].distance <= MATCH.accept && clearWinner) return { kind: 'match', ranking };
  return { kind: 'unsure', ranking };
}

/** Decodes base64 without relying on atob or Buffer (not available everywhere in React Native). */
export function base64ToBytes(b64: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Int16Array(128).fill(-1);
  for (let i = 0; i < alphabet.length; i++) lookup[alphabet.charCodeAt(i)] = i;
  const clean = b64.replace(/^data:[^,]*,/, '').replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let o = 0;
  for (let i = 0; i < clean.length; i++) {
    buffer = (buffer << 6) | lookup[clean.charCodeAt(i)];
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (buffer >> bits) & 0xff;
    }
  }
  return out.subarray(0, o);
}
