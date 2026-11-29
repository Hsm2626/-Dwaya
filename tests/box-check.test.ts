// "Show me the box": the fingerprint and the decision, tested on synthetic box photos
// (tests/boxes.ts) taken in different light, with noise, off-centre, smaller and rotated.
import {
  base64ToBytes,
  boxDistance,
  colourDistance,
  colourHistogram,
  fingerprintFromPixels,
  hamming,
  matchBox,
  normaliseLight,
} from '../src/lib/fingerprint';
import { DESIGNS, type Design, type Shot, UNKNOWN, photo, throughPhonePipeline } from './boxes';
import { equal, ok, runAll, test } from './harness';

const fp = (d: Design, s: Shot = {}) => {
  const p = throughPhonePipeline(photo(d, s));
  return fingerprintFromPixels(p.data, p.w, p.h);
};
const refs = Object.entries(DESIGNS).map(([medicineId, d]) => ({ medicineId, fp: fp(d) }));

const NAMED: Record<string, Shot> = {
  dim: { brightness: 0.75 },
  bright: { brightness: 1.2 },
  warmLight: { warm: true, brightness: 0.9 },
  noisy: { noise: 18, seed: 3 },
  offCentre: { dx: -0.07, dy: 0.05 },
  upsideDown: { rotate: 180 },
  sideways: { rotate: 90 },
  everything: { brightness: 0.85, warm: true, noise: 10, fill: 0.75, dx: 0.04, rotate: 270 },
};

test('each box is recognised in 8 kinds of photo, and never confused with another box', () => {
  let right = 0;
  let wrong = 0;
  for (const [id, d] of Object.entries(DESIGNS)) {
    for (const s of Object.values(NAMED)) {
      const m = matchBox(fp(d, s), refs);
      if (m.kind === 'match') m.ranking[0].medicineId === id ? right++ : wrong++;
    }
  }
  equal(wrong, 0, 'wrong answers');
  ok(right >= 38, `recognised ${right} of 40`);
});

test('200 random photos: at least 90% recognised, 0 wrong; 60 photos of a box that is not one of the patient boxes: never matched', () => {
  let seed = 12345;
  const r = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
  const shot = (i: number): Shot => ({
    brightness: 0.7 + r() * 0.55,
    warm: r() < 0.4,
    noise: r() * 20,
    fill: 0.7 + r() * 0.25,
    dx: (r() - 0.5) * 0.12,
    dy: (r() - 0.5) * 0.12,
    rotate: ([0, 90, 180, 270] as const)[Math.floor(r() * 4)],
    seed: i + 1,
  });
  let right = 0;
  let wrong = 0;
  for (const [id, d] of Object.entries(DESIGNS)) {
    for (let i = 0; i < 40; i++) {
      const m = matchBox(fp(d, shot(i)), refs);
      if (m.kind === 'match') m.ranking[0].medicineId === id ? right++ : wrong++;
    }
  }
  let unknownMatched = 0;
  for (let i = 0; i < 60; i++) if (matchBox(fp(UNKNOWN, shot(i)), refs).kind === 'match') unknownMatched++;
  equal(wrong, 0, 'wrong answers');
  ok(right >= 180, `recognised ${right} of 200`);
  equal(unknownMatched, 0, 'unknown box matched');
});

test('rotation: a box photographed sideways has (almost) the same hash in one of the 4 rotations', () => {
  const upright = fp(DESIGNS.C);
  const sideways = fp(DESIGNS.C, { rotate: 90 });
  const best = Math.min(...sideways.rotations.map((h) => hamming(h, upright.dhash)));
  ok(best <= 6, `best rotation differs by ${best} bits of 64`);
  ok(hamming(sideways.dhash, upright.dhash) > best, 'unrotated hash is worse');
});

test('light correction: the same box in a dim room and by a bright window has nearly the same colours', () => {
  const dim = throughPhonePipeline(photo(DESIGNS.D, { brightness: 0.75, fill: 0.95 }));
  const bright = throughPhonePipeline(photo(DESIGNS.D, { brightness: 1.2, fill: 0.95 }));
  const raw = colourDistance(colourHistogram({ data: dim.data, w: dim.w, h: dim.h }), colourHistogram({ data: bright.data, w: bright.w, h: bright.h }));
  const fixed = colourDistance(colourHistogram(normaliseLight({ data: dim.data, w: dim.w, h: dim.h })), colourHistogram(normaliseLight({ data: bright.data, w: bright.w, h: bright.h })));
  ok(fixed < raw, `corrected ${fixed.toFixed(2)} < raw ${raw.toFixed(2)}`);
  ok(fixed < 0.15, 'corrected distance is small');
});

test('decision rules: identical = match, two equally close boxes = unsure, far = none', () => {
  const a = fp(DESIGNS.A);
  equal(matchBox(a, [{ medicineId: 'a', fp: a }]).kind, 'match', 'identical');
  equal(matchBox(a, [{ medicineId: 'a', fp: a }, { medicineId: 'twin', fp: a }]).kind, 'unsure', 'two identical candidates');
  equal(matchBox(fp(UNKNOWN), [{ medicineId: 'a', fp: a }]).kind, 'none', 'different box');
  equal(matchBox(a, []).kind, 'none', 'no reference photos');
  ok(boxDistance(a, a) < 0.001, 'distance to itself is 0');
});

test('several photos of one medicine: the closest one counts', () => {
  const sideways = fp(DESIGNS.B, { rotate: 90, brightness: 1.15 });
  const m = matchBox(sideways, [...refs, { medicineId: 'B', fp: sideways }]);
  equal([m.kind, m.ranking[0].medicineId], ['match', 'B'], 'extra photo used');
  equal(m.ranking.filter((c) => c.medicineId === 'B').length, 1, 'one entry per medicine');
});

test('base64 decoding (no atob or Buffer on the phone) gives the exact JPEG bytes', () => {
  const { jpeg } = throughPhonePipeline(photo(DESIGNS.A));
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let b64 = '';
  for (let i = 0; i < jpeg.length; i += 3) {
    const n = (jpeg[i] << 16) | ((jpeg[i + 1] ?? 0) << 8) | (jpeg[i + 2] ?? 0);
    b64 += A[(n >> 18) & 63] + A[(n >> 12) & 63] + (i + 1 < jpeg.length ? A[(n >> 6) & 63] : '=') + (i + 2 < jpeg.length ? A[n & 63] : '=');
  }
  equal(Array.from(base64ToBytes(b64)), Array.from(jpeg), 'bytes');
  equal(Array.from(base64ToBytes(`data:image/jpeg;base64,${b64}`)).length, jpeg.length, 'data URL prefix ignored');
});

export default runAll;
