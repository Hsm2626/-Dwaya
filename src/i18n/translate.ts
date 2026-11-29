import type { Lang } from '../types';
import { S, type StringKey } from './strings';

const IDX: Record<Lang, number> = { dj: 0, ar: 1, fr: 2, en: 3 };

/** Text for one key in one language, with {placeholders} filled in. No React, no store: usable anywhere. */
export function translate(lang: Lang, key: StringKey, vars?: Record<string, string | number>): string {
  let out: string = S[key][IDX[lang]];
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}
