import { allergyLabel } from '../data/allergies';
import type { FoodRel, Lang, MedInfo, UnitId } from '../types';
import { detectProvider } from './secret';

/** Default models. They can be changed in Settings without touching the code. */
export const DEFAULT_MODELS = {
  claude: 'claude-sonnet-5-5',
  gemini: 'gemini-3.8-flash',
};

export interface ScanImage {
  base64: string;
  mime: 'image/jpeg' | 'image/png';
}

const LANG_DESC: Record<Lang, string> = {
  dj: 'Moroccan Darija written in Arabic script, with simple everyday words, the way a Moroccan pharmacist talks to an elderly patient (not Modern Standard Arabic)',
  ar: 'simple Modern Standard Arabic',
  fr: 'simple French',
  en: 'simple English',
};

const UNITS: UnitId[] = ['pill', 'capsule', 'sachet', 'spoon', 'drop', 'puff', 'ml', 'injection'];
const FOODS: FoodRel[] = ['before', 'after', 'with', 'empty', 'any'];

function buildPrompt(lang: Lang, allergyIds: string[], otherAllergies: string) {
  const allergies = [...allergyIds.map((id) => allergyLabel(id, 'en')), ...otherAllergies.split(/[,،;\n]/).map((s) => s.trim())]
    .filter(Boolean)
    .join(', ');
  const system = `You help pharmacists in Morocco explain medicines to elderly patients, many of whom cannot read.
You receive photos of a medicine's package leaflet (notice), technical sheet or box, usually in French and sometimes in Arabic.
Rules:
- Use ONLY information visible in the photos. If something is not visible, leave the field empty. Never invent doses or facts.
- Be short and concrete. Each list item has at most 14 words. Lists have at most 4 items.
- Write every patient-facing text field in ${LANG_DESC[lang]}.
- Keep the medicine name and active ingredients in Latin letters as printed.
- The prescription and the pharmacist always come first; say so in how_to_take when relevant.
- Reply with one JSON object only, no markdown, no comments.`;

  const user = `Patient allergies: ${allergies || 'none recorded'}.

Return this JSON:
{
  "is_medicine_document": true or false,
  "name": "brand name and strength as printed, e.g. Doliprane 1000 mg",
  "name_spoken_arabic": "the brand name only, written in Arabic letters as Moroccans pronounce it, e.g. Doliprane -> دوليبران",
  "active_ingredients": ["..."],
  "purpose": "what it treats, one short sentence",
  "how_to_take": "usual way to take it according to the leaflet, one or two short sentences",
  "warnings": ["key precautions and interactions"],
  "side_effects": ["most common side effects"],
  "stop_and_call": ["danger signs: stop the medicine and call the pharmacist, the doctor or 141"],
  "allergy_alert": { "risk": true or false, "reason": "if the medicine or its ingredients may trigger one of the patient's allergies (including cross-allergies, e.g. penicillin and amoxicillin), explain in one sentence; otherwise empty" },
  "suggested": { "dose_amount": number or null, "unit": one of ${JSON.stringify(UNITS)} or null, "times_per_day": number or null, "food": one of ${JSON.stringify(FOODS)} or null },
  "spoken_summary": "3 to 5 short sentences to be read aloud to the patient: what it is for, how to take it, the main warning, and when to call",
  "confidence": "high" if the text was clearly readable, "medium" or "low" otherwise
}`;
  return { system, user };
}

/** Error from the AI provider, with the HTTP status so we can decide to retry. */
function apiError(message: string, status: number): Error & { status: number } {
  return Object.assign(new Error(message), { status });
}

// Busy or unavailable model: try the next one instead of failing the scan.
const RETRYABLE = new Set([404, 408, 429, 500, 502, 503, 504, 529]);
const GEMINI_CHAIN = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'];
const CLAUDE_CHAIN = ['claude-sonnet-5-5', 'claude-haiku-5-5'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function withFallback(preferred: string, chain: string[], call: (model: string) => Promise<string>): Promise<string> {
  const models = [preferred, ...chain.filter((m) => m !== preferred)];
  const errors: string[] = [];
  for (const model of models) {
    try {
      return await call(model);
    } catch (e) {
      const status = typeof (e as { status?: unknown })?.status === 'number' ? (e as { status: number }).status : 0;
      errors.push(`${model}: ${(e as Error).message}`);
      if (!RETRYABLE.has(status)) throw new Error(errors.join(' | '));
      await sleep(800);
    }
  }
  throw new Error(errors.join(' | '));
}

async function callClaude(key: string, model: string, system: string, user: string, images: ScanImage[]): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      // needed only when the app runs in a web browser (preview); harmless on phones
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model,
      max_tokens: 2000,
      system,
      messages: [
        {
          role: 'user',
          content: [
            ...images.map((img) => ({ type: 'image', source: { type: 'base64', media_type: img.mime, data: img.base64 } })),
            { type: 'text', text: user },
          ],
        },
      ],
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw apiError(data?.error?.message ?? `Claude API error ${res.status}`, res.status);
  return (data?.content ?? []).filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join('');
}

async function callGemini(key: string, model: string, system: string, user: string, images: ScanImage[]): Promise<string> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [
        {
          role: 'user',
          parts: [...images.map((img) => ({ inlineData: { mimeType: img.mime, data: img.base64 } })), { text: user }],
        },
      ],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw apiError(`${res.status} ${data?.error?.status ?? ''} ${data?.error?.message ?? 'Gemini API error'}`.trim(), res.status);
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  return parts.map((p: { text?: string }) => p.text ?? '').join('');
}

function parseJson(text: string): any {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The AI did not return JSON');
  return JSON.parse(text.slice(start, end + 1));
}

const arr = (v: unknown, max = 4): string[] =>
  Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean).slice(0, max) : [];
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** Thrown when the photos are not a medicine document. Checked by name, which survives transpiling. */
export const NOT_MEDICINE = 'NotMedicineError';

/** F1: read leaflet photos and return a short, patient-friendly summary. */
export async function analyzeLeaflet(opts: {
  images: ScanImage[];
  lang: Lang;
  apiKey: string;
  model?: string;
  allergyIds: string[];
  otherAllergies: string;
}): Promise<MedInfo> {
  const provider = detectProvider(opts.apiKey);
  if (!provider) throw new Error('Unknown API key');
  const { system, user } = buildPrompt(opts.lang, opts.allergyIds, opts.otherAllergies);
  const model = opts.model?.trim() || DEFAULT_MODELS[provider];
  const key = opts.apiKey.trim();
  const raw =
    provider === 'claude'
      ? await withFallback(model, CLAUDE_CHAIN, (m) => callClaude(key, m, system, user, opts.images))
      : await withFallback(model, GEMINI_CHAIN, (m) => callGemini(key, m, system, user, opts.images));
  const j = parseJson(raw);
  if (j.is_medicine_document === false) throw Object.assign(new Error('not a medicine document'), { name: NOT_MEDICINE });

  const s = j.suggested ?? {};
  const unit = UNITS.includes(s.unit) ? (s.unit as UnitId) : null;
  const food = FOODS.includes(s.food) ? (s.food as FoodRel) : null;
  const conf = ['high', 'medium', 'low'].includes(j.confidence) ? j.confidence : 'medium';

  return {
    name: str(j.name),
    spokenName: str(j.name_spoken_arabic),
    activeIngredients: arr(j.active_ingredients, 6),
    purpose: str(j.purpose),
    howToTake: str(j.how_to_take),
    warnings: arr(j.warnings),
    sideEffects: arr(j.side_effects),
    stopAndCall: arr(j.stop_and_call, 3),
    allergyAlert: j.allergy_alert?.risk ? { risk: true, reason: str(j.allergy_alert.reason) } : null,
    spokenSummary: str(j.spoken_summary),
    confidence: conf,
    lang: opts.lang,
    source: 'ai',
    createdAt: new Date().toISOString(),
    suggested: {
      doseAmount: typeof s.dose_amount === 'number' && s.dose_amount > 0 && s.dose_amount <= 60 ? s.dose_amount : null,
      unit,
      timesPerDay: typeof s.times_per_day === 'number' && s.times_per_day > 0 ? Math.min(6, Math.round(s.times_per_day)) : null,
      food,
    },
  };
}
