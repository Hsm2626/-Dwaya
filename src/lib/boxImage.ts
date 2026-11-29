import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';

import { base64ToBytes, fingerprintFromPixels, type QueryFingerprint, SOURCE_SIZE } from './fingerprint';

/** Frees the native bitmap behind an image reference right away (camera photos can be 30 MB or more). */
function release(ref: unknown) {
  try {
    (ref as { release?: () => void }).release?.();
  } catch {}
}

/**
 * Photo file -> fingerprint, on the phone, with little memory:
 *   1. shrink the full photo to 160 pixels wide (the only time the big photo is decoded);
 *   2. from that small copy, keep the central square (phone photos are tall, boxes are wide)
 *      and reduce it to 40 x 40;
 *   3. jpeg-js gives the pixel values in plain JavaScript.
 * No network is used.
 */
export async function fingerprintFromUri(uri: string): Promise<QueryFingerprint> {
  const shrink = ImageManipulator.manipulate(uri);
  shrink.resize({ width: 160 });
  const small = await shrink.renderAsync();
  let smallUri: string;
  let side: number;
  let w: number;
  let h: number;
  try {
    w = small.width;
    h = small.height;
    side = Math.min(w, h);
    smallUri = (await small.saveAsync({ format: SaveFormat.JPEG, compress: 0.95 })).uri;
  } finally {
    release(small);
  }

  const ctx = ImageManipulator.manipulate(smallUri);
  ctx.crop({ originX: Math.floor((w - side) / 2), originY: Math.floor((h - side) / 2), width: side, height: side });
  ctx.resize({ width: SOURCE_SIZE, height: SOURCE_SIZE });
  const tiny = await ctx.renderAsync();
  let base64: string | undefined;
  try {
    base64 = (await tiny.saveAsync({ format: SaveFormat.JPEG, compress: 1, base64: true })).base64;
  } finally {
    release(tiny);
  }
  if (!base64) throw new Error('No image data');
  const img = decode(base64ToBytes(base64), { useTArray: true, formatAsRGBA: true });
  return fingerprintFromPixels(img.data, img.width, img.height);
}
