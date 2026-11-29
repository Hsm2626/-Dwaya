// Latin to Arabic letters, French pronunciation. Gives a first guess for the
// spoken name ("Doliprane" -> "دوليبران"); the pharmacist can correct it.

const DIGRAPHS: [string, string][] = [
  ['eau', 'و'],
  ['ou', 'و'],
  ['au', 'و'],
  ['oi', 'وا'],
  ['ai', 'ي'],
  ['ei', 'ي'],
  ['ch', 'ش'],
  ['ph', 'ف'],
  ['th', 'ت'],
  ['qu', 'ك'],
  ['gn', 'ني'],
  ['ck', 'ك'],
];

const SINGLE: Record<string, string> = {
  b: 'ب', d: 'د', f: 'ف', j: 'ج', k: 'ك', l: 'ل', m: 'م', n: 'ن', p: 'ب', q: 'ك', r: 'ر', t: 'ت', v: 'ف', w: 'و', x: 'كس', z: 'ز',
  a: 'ا', i: 'ي', o: 'و', u: 'و', y: 'ي',
};

const VOWELS = 'aeiouy';
const isV = (ch: string | undefined) => !!ch && VOWELS.includes(ch);

export function transliterate(latin: string): string {
  const word = latin
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    // drop strengths and forms: "1000 mg", "5mg/ml", "cp", "comprime"...
    .replace(/\d+([.,]\d+)?\s*(mg|g|ml|mcg|µg|ui|%)?(\/\s*\w+)?/g, ' ')
    .replace(/\b(comprimes?|cp|gelules?|sachets?|sirop|creme|pommade|injectable|solution|buvable|effervescent|lp|retard|forte)\b/g, ' ')
    .replace(/[^a-z\s-]/g, ' ')
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean);

  return word
    .map((w) => {
      let out = '';
      let i = 0;
      while (i < w.length) {
        const rest = w.slice(i);
        const prev = w[i - 1] ?? '';
        const next = w[i + 1] ?? '';
        if (i > 0 && w[i] === prev && !isV(w[i])) {
          i++;
          continue; // double consonant
        }
        // nasal vowels: an/en before a consonant or at the end, am/em before b or p
        const after = w[i + 2];
        const nasalN = /^[ae]n/.test(rest) && (after === undefined || (!isV(after) && after !== 'n'));
        const nasalM = /^[ae]m/.test(rest) && (after === 'b' || after === 'p');
        if (nasalN || nasalM) {
          out += i === 0 ? 'أن' : 'ان';
          i += 2;
          continue;
        }
        const dg = DIGRAPHS.find(([lat]) => rest.startsWith(lat));
        if (dg) {
          out += i === 0 && isV(dg[0][0]) ? 'أ' + dg[1] : dg[1];
          i += dg[0].length;
          continue;
        }
        const c = w[i];
        if (c === 'e') {
          if (i === w.length - 1) {
            i++;
            continue; // silent final e
          }
          out += i === 0 ? 'إ' : 'ي';
          i++;
          continue;
        }
        if (c === 'h') {
          i++;
          continue;
        }
        if (c === 'c') {
          out += next && 'eiy'.includes(next) ? 'س' : 'ك';
          i++;
          continue;
        }
        if (c === 'g') {
          out += next && 'eiy'.includes(next) ? 'ج' : 'غ';
          i++;
          continue;
        }
        if (c === 's') {
          const between = isV(prev) && isV(next);
          if (i === w.length - 1 && w.length > 3) {
            i++;
            continue; // silent final s
          }
          out += between ? 'ز' : 'س';
          i++;
          continue;
        }
        if (isV(c) && i === 0) {
          out += c === 'a' ? 'أ' : c === 'i' || c === 'y' ? 'إي' : 'أو';
          i++;
          continue;
        }
        out += SINGLE[c] ?? '';
        i++;
      }
      return out;
    })
    .join(' ')
    .trim();
}
