// The AI leaflet scan, with the network replaced by a fake fetch.
import { test, equal, ok, runAll } from './harness';
import { analyzeLeaflet, NOT_MEDICINE } from '../src/lib/ai';
import { detectProvider } from '../src/lib/secret';

const answer = (body: object) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] }) });
const leaflet = { is_medicine_document: true, name: 'Doliprane 1000 mg', name_spoken_arabic: 'دوليبران', active_ingredients: ['paracetamol'], purpose: 'Pain and fever', how_to_take: '1 tablet', warnings: [], side_effects: [], stop_and_call: [], allergy_alert: { risk: false, reason: '' }, suggested: { dose_amount: 1, unit: 'pill', times_per_day: 3, food: 'after' }, spoken_summary: '...', confidence: 'high' };
const scan = () => analyzeLeaflet({ images: [{ base64: 'AA', mime: 'image/jpeg' }], lang: 'dj', apiKey: 'AQ.test', allergyIds: [], otherAllergies: '' });

test('keys are routed to the right provider', () => {
  equal(detectProvider('sk-ant-abc'), 'claude');
  equal(detectProvider('AIzaSyabc'), 'gemini');
  equal(detectProvider('AQ.abc'), 'gemini');
  equal(detectProvider('hello'), null);
});

test('a busy model (503) falls back to the next model', async () => {
  const tried: string[] = [];
  (globalThis as any).fetch = async (url: string) => {
    const model = url.split('/models/')[1].split(':')[0];
    tried.push(model);
    return tried.length === 1 ? { ok: false, status: 503, json: async () => ({ error: { message: 'overloaded' } }) } : answer(leaflet);
  };
  const r = await scan();
  equal(tried, ['gemini-3.8-flash', 'gemini-3.7-flash'], 'fallback order');
  equal([r.name, r.suggested?.unit, r.suggested?.timesPerDay], ['Doliprane 1000 mg', 'pill', 3]);
});

test('a photo that is not a leaflet is rejected', async () => {
  (globalThis as any).fetch = async () => answer({ ...leaflet, is_medicine_document: false });
  let name = '';
  try { await scan(); } catch (e) { name = (e as Error).name; }
  equal(name, NOT_MEDICINE);
});

test('unknown values from the model are dropped, not trusted', async () => {
  (globalThis as any).fetch = async () => answer({ ...leaflet, suggested: { dose_amount: -2, unit: 'bucket', times_per_day: 40, food: 'midnight' } });
  const r = await scan();
  equal(r.suggested, { doseAmount: null, unit: null, timesPerDay: 6, food: null });
  ok(r.confidence === 'high', 'confidence lost');
});

export default runAll;
