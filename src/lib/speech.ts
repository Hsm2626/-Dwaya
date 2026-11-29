import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

import type { Lang } from '../types';

const LANG_CODE: Record<Lang, string> = { dj: 'ar', ar: 'ar', fr: 'fr-FR', en: 'en-US' };

let voices: Speech.Voice[] | null = null;

async function loadVoices(): Promise<Speech.Voice[]> {
  if (voices && voices.length) return voices;
  try {
    voices = await Speech.getAvailableVoicesAsync();
  } catch {
    voices = [];
  }
  return voices;
}

/**
 * Pick the best installed voice for a language.
 * On Android, Google voices whose id contains "local" work offline, "network" ones need internet,
 * so we prefer local voices. For Arabic we prefer a Moroccan or Maghreb voice if the phone has one.
 */
export async function pickVoice(lang: Lang): Promise<Speech.Voice | undefined> {
  const list = await loadVoices();
  const base = LANG_CODE[lang].slice(0, 2);
  const candidates = list.filter((v) => (v.language || '').toLowerCase().startsWith(base));
  if (!candidates.length) return undefined;
  const score = (v: Speech.Voice) => {
    const id = `${v.identifier} ${v.name}`.toLowerCase();
    const l = (v.language || '').toLowerCase();
    let s = 0;
    if (id.includes('local')) s += 4;
    if (id.includes('network')) s -= 3;
    if (v.quality === Speech.VoiceQuality.Enhanced) s += 1;
    if (base === 'ar' && (l.includes('ma') || l.includes('dz') || l.includes('tn'))) s += 2;
    if (base === 'fr' && l.includes('fr-fr')) s += 1;
    return s;
  };
  return [...candidates].sort((a, b) => score(b) - score(a))[0];
}

export async function voiceStatus(lang: Lang): Promise<{ available: boolean; offline: boolean | null; name?: string }> {
  if (Platform.OS === 'web') return { available: true, offline: null };
  const v = await pickVoice(lang);
  if (!v) return { available: false, offline: false };
  const id = `${v.identifier} ${v.name}`.toLowerCase();
  return { available: true, offline: id.includes('network') ? false : id.includes('local') ? true : null, name: v.name };
}

/** Speak and resolve when finished (or stopped). */
export async function speak(text: string, lang: Lang, rate = 0.85): Promise<void> {
  if (!text.trim()) return;
  const voice = await pickVoice(lang);
  await Speech.stop();
  return new Promise((resolve) => {
    const chunks = splitForTts(text);
    let i = 0;
    const next = () => {
      if (i >= chunks.length) return resolve();
      Speech.speak(chunks[i++], {
        language: voice?.language ?? LANG_CODE[lang],
        voice: voice?.identifier,
        rate,
        pitch: 1.0,
        onDone: next,
        onStopped: () => resolve(),
        onError: () => resolve(),
      });
    };
    next();
  });
}

export function stopSpeaking() {
  Speech.stop().catch(() => {});
}

/** Android text-to-speech limits input length; long summaries are spoken sentence by sentence. */
function splitForTts(text: string): string[] {
  const max = Math.min(Speech.maxSpeechInputLength || 4000, 3500);
  if (text.length <= max) return [text];
  const out: string[] = [];
  let cur = '';
  const sentences = text.replace(/([.!?؟،])\s+/g, '$1\n').split('\n');
  for (const part of sentences) {
    if ((cur + ' ' + part).length > max) {
      if (cur) out.push(cur);
      cur = part;
    } else cur = cur ? `${cur} ${part}` : part;
  }
  if (cur) out.push(cur);
  return out;
}
