// The Darija sentence engine: dose wording in 4 languages and the spoken reminder.
import { test, equal, ok, runAll } from './harness';
import { doseText, reminderSentence } from '../src/lib/reminderText';
import { transliterate } from '../src/lib/transliterate';
import { demoMeds } from '../src/data/examples';
import type { Lang } from '../src/types';

const cases: [number, Parameters<typeof doseText>[1], Lang, string][] = [
  [1, 'pill', 'dj', 'حبة وحدة'],
  [2, 'pill', 'dj', 'جوج حبات'],
  [0.5, 'pill', 'dj', 'نص حبة'],
  [1.5, 'pill', 'dj', 'حبة ونص'],
  [3, 'pill', 'dj', 'تلاتة د الحبات'],
  [1, 'sachet', 'dj', 'صاشي واحد'],
  [20, 'drop', 'dj', '20 نقطة'],
  [2, 'pill', 'ar', 'حبتين'],
  [1, 'pill', 'fr', '1 comprimé'],
  [2, 'capsule', 'fr', '2 gélules'],
  [1.5, 'spoon', 'fr', '1,5 cuillère'],
  [0.5, 'pill', 'en', 'half a tablet'],
  [2, 'puff', 'en', '2 puffs'],
];
for (const [n, unit, lang, want] of cases) {
  test(`dose text: ${n} ${unit} in ${lang}`, () => equal(doseText(n, unit, lang), want));
}

test('reminder sentence names the patient and every medicine due', () => {
  const [dol, glu] = demoMeds('dj');
  const s = reminderSentence([dol, glu], 'dj', 'فاطمة');
  ok(s.includes('فاطمة'), 'patient name missing');
  ok(s.includes(dol.spokenName || dol.name) && s.includes(glu.spokenName || glu.name), 'a medicine name is missing');
});

test('reminder sentence exists in all 4 languages', () => {
  const meds = demoMeds('en').slice(0, 1);
  for (const l of ['dj', 'ar', 'fr', 'en'] as Lang[]) ok(reminderSentence(meds, l, 'Fatima').length > 20, `empty sentence in ${l}`);
});

test('French medicine names are spelled in Arabic letters for the voice', () => {
  const out = transliterate('Doliprane');
  ok(/[؀-ۿ]/.test(out) && !/[a-z]/i.test(out), `not Arabic letters: ${out}`);
});

export default runAll;
