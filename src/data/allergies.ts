import type { Lang } from '../types';

/**
 * Common drug allergies, with keywords used to warn when a medicine may contain them.
 * The keyword check is a safety net only. The pharmacist remains responsible for the check.
 */
export const ALLERGIES: { id: string; label: Record<Lang, string>; keywords: string[] }[] = [
  {
    id: 'penicillin',
    label: { dj: 'البينيسيلين', ar: 'البنسلين', fr: 'Pénicilline', en: 'Penicillin' },
    keywords: ['penicill', 'pénicill', 'amoxicil', 'ampicil', 'augmentin', 'clamoxyl', 'cloxacil', 'oxacil', 'piperacil', 'bactox', 'hiconcil', 'بنسلين', 'بينيسيلين', 'أموكسيسيلين'],
  },
  {
    id: 'aspirin',
    label: { dj: 'الأسبرين', ar: 'الأسبرين', fr: 'Aspirine', en: 'Aspirin' },
    keywords: ['aspirin', 'aspirine', 'acetylsalicyl', 'acétylsalicyl', 'aspegic', 'aspégic', 'kardegic', 'kardégic', 'أسبرين'],
  },
  {
    id: 'nsaid',
    label: { dj: 'دوا الالتهاب (إيبوبروفين...)', ar: 'مضادات الالتهاب (إيبوبروفين...)', fr: 'Anti-inflammatoires (AINS)', en: 'NSAIDs (ibuprofen...)' },
    keywords: ['ibuprof', 'diclofen', 'ketoprof', 'kétoprof', 'naproxen', 'naproxèn', 'piroxicam', 'meloxicam', 'méloxicam', 'celecoxib', 'célécoxib', 'voltarene', 'voltarène', 'advil', 'brufen', 'nurofen', 'profenid', 'aspirin', 'acetylsalicyl', 'acétylsalicyl', 'إيبوبروفين', 'ديكلوفيناك'],
  },
  {
    id: 'sulfa',
    label: { dj: 'السولفاميد', ar: 'السلفوناميد', fr: 'Sulfamides', en: 'Sulfonamides' },
    keywords: ['sulfamid', 'sulfonamid', 'sulfameth', 'sulfamét', 'cotrimoxazol', 'bactrim', 'سلفاميد'],
  },
  {
    id: 'cephalosporin',
    label: { dj: 'السيفالوسبورين', ar: 'السيفالوسبورين', fr: 'Céphalosporines', en: 'Cephalosporins' },
    keywords: ['cef', 'ceph', 'oroken', 'orelox', 'rocephin', 'سيفالوسبورين'],
  },
  {
    id: 'codeine',
    label: { dj: 'الكوديين', ar: 'الكودايين', fr: 'Codéine', en: 'Codeine' },
    keywords: ['codein', 'codéin', 'codoliprane', 'كودايين', 'كوديين'],
  },
  {
    id: 'iodine',
    label: { dj: 'اليود', ar: 'اليود', fr: 'Iode', en: 'Iodine' },
    keywords: ['iode', 'iodine', 'povidone', 'betadine', 'amiodarone', 'اليود'],
  },
  {
    id: 'lactose',
    label: { dj: 'اللاكتوز', ar: 'اللاكتوز', fr: 'Lactose', en: 'Lactose' },
    keywords: ['lactose', 'لاكتوز'],
  },
];

export const allergyLabel = (id: string, lang: Lang) => ALLERGIES.find((a) => a.id === id)?.label[lang] ?? id;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isArabic = (s: string) => /[\u0600-\u06FF]/.test(s);

/** Latin keywords must start a word ("iode" must not match "periode"); Arabic ones may carry a prefix like "ال". */
function containsKeyword(hay: string, keyword: string): boolean {
  const k = norm(keyword);
  if (isArabic(k)) return hay.includes(k);
  return new RegExp(`(^|[^a-z])${escape(k)}`).test(hay);
}

/** Returns the labels of the patient's allergies that may match the given medicine texts. */
export function findAllergyMatches(texts: string[], allergyIds: string[], other: string, lang: Lang): string[] {
  const hay = norm(texts.filter(Boolean).join(' '));
  if (!hay.trim()) return [];
  const hits: string[] = [];
  for (const id of allergyIds) {
    const a = ALLERGIES.find((x) => x.id === id);
    if (!a) continue;
    if (a.keywords.some((k) => containsKeyword(hay, k))) hits.push(a.label[lang]);
  }
  for (const word of other.split(/[,،;\n]/).map((w) => w.trim()).filter((w) => w.length >= 3)) {
    if (containsKeyword(hay, word)) hits.push(word);
  }
  return [...new Set(hits)];
}
