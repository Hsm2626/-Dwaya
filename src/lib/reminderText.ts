import { translate } from '../i18n';
import { unitById } from '../data/units';
import type { FoodRel, Lang, Medication, UnitId } from '../types';

const DJ_NUM: Record<number, string> = { 3: 'تلاتة', 4: 'ربعة', 5: 'خمسة', 6: 'ستة', 7: 'سبعة', 8: 'تمنية', 9: 'تسعود', 10: 'عشرة' };

const fmt = (n: number, lang: Lang) => (lang === 'fr' ? String(n).replace('.', ',') : String(n));

/** "حبة وحدة", "جوج حبات", "نص حبة", "2 comprimés"... */
export function doseText(amount: number, unitId: UnitId, lang: Lang): string {
  const f = unitById(unitId).forms[lang];
  const whole = Math.floor(amount);
  const frac = Math.round((amount - whole) * 100) / 100;

  if (lang === 'dj') {
    const one = f.g === 'm' ? 'واحد' : 'وحدة';
    if (amount === 0.25) return `ربع ${f.s}`;
    if (amount === 0.5) return `نص ${f.s}`;
    if (amount === 1) return `${f.s} ${one}`;
    if (amount === 1.5) return `${f.s} ونص`;
    if (amount === 2) return `جوج ${f.pl}`;
    if (amount === 2.5) return `جوج ${f.pl} ونص`;
    if (frac === 0 && DJ_NUM[whole]) return `${DJ_NUM[whole]} د ال${f.pl}`;
    return `${fmt(amount, lang)} ${amount > 10 ? f.s : f.pl}`;
  }
  if (lang === 'ar') {
    const one = f.g === 'm' ? 'واحد' : 'واحدة';
    if (amount === 0.25) return `ربع ${f.s}`;
    if (amount === 0.5) return `نصف ${f.s}`;
    if (amount === 1) return `${f.s} ${one}`;
    if (amount === 1.5) return `${f.s} ونصف`;
    if (amount === 2) return f.du ?? `2 ${f.pl}`;
    if (frac === 0 && whole >= 3 && whole <= 10) return `${whole} ${f.pl}`;
    return `${fmt(amount, lang)} ${f.s}`;
  }
  if (lang === 'fr') {
    if (amount === 0.25) return `un quart de ${f.s}`;
    if (amount === 0.5) return f.s === 'ml' ? '0,5 ml' : `un demi-${f.s}`;
    return `${fmt(amount, lang)} ${amount >= 2 ? f.pl : f.s}`;
  }
  if (amount === 0.25) return `a quarter ${f.s}`;
  if (amount === 0.5) return f.s === 'ml' ? '0.5 ml' : `half a ${f.s}`;
  return `${fmt(amount, lang)} ${amount === 1 ? f.s : f.pl}`;
}

const FOOD_KEY = { before: 'foodBefore', after: 'foodAfter', with: 'foodWith', empty: 'foodEmpty' } as const;

export function foodLabel(food: FoodRel, lang: Lang): string {
  if (food === 'any') return '';
  return translate(lang, FOOD_KEY[food]);
}

/** Short line for cards: "حبة وحدة · من بعد الماكلة" */
export function doseLine(med: Medication, lang: Lang): string {
  const f = foodLabel(med.food, lang);
  return f ? `${doseText(med.doseAmount, med.unit, lang)} · ${f}` : doseText(med.doseAmount, med.unit, lang);
}

export const nameFor = (med: Medication, lang: Lang) =>
  lang === 'dj' || lang === 'ar' ? med.spokenName?.trim() || med.name : med.name;

function foodPhrase(food: FoodRel, lang: Lang): string {
  if (food === 'any') return '';
  const map: Record<Lang, Record<Exclude<FoodRel, 'any'>, string>> = {
    dj: { before: 'قبل الماكلة', after: 'من بعد الماكلة', with: 'مع الماكلة', empty: 'على الريق' },
    ar: { before: 'قبل الأكل', after: 'بعد الأكل', with: 'مع الأكل', empty: 'على معدة فارغة' },
    fr: { before: 'avant le repas', after: 'après le repas', with: 'pendant le repas', empty: 'à jeun' },
    en: { before: 'before eating', after: 'after eating', with: 'with food', empty: 'on an empty stomach' },
  };
  return map[lang][food];
}

/**
 * The sentence spoken at dose time. Written to be read by an Arabic text-to-speech voice,
 * so medicine names use their Arabic-letter pronunciation in Darija and Arabic.
 */
export function reminderSentence(meds: Medication[], lang: Lang, patientName: string): string {
  const name = patientName.trim();
  const parts: string[] = [];
  if (lang === 'dj') {
    parts.push(name ? `السلام عليكم ${name}.` : 'السلام عليكم.');
    parts.push('دابا وقت الدوا.');
    meds.forEach((m, i) => {
      const food = foodPhrase(m.food, lang);
      parts.push(`${i === 0 ? 'خود' : 'وخود'} ${doseText(m.doseAmount, m.unit, lang)} ديال ${nameFor(m, lang)}${food ? ' ' + food : ''}.`);
    });
    parts.push(meds.length > 1 ? 'منين تشربهم، ورك على البوطونة الخضرا.' : 'منين تشربو، ورك على البوطونة الخضرا.');
    parts.push('الله يجيب الشفا.');
  } else if (lang === 'ar') {
    parts.push(name ? `السلام عليكم ${name}.` : 'السلام عليكم.');
    parts.push('حان وقت الدواء.');
    meds.forEach((m, i) => {
      const food = foodPhrase(m.food, lang);
      parts.push(`${i === 0 ? 'تناول' : 'وتناول'} ${doseText(m.doseAmount, m.unit, lang)} من ${nameFor(m, lang)}${food ? ' ' + food : ''}.`);
    });
    parts.push('بعد ذلك اضغط على الزر الأخضر.');
    parts.push('شفاك الله.');
  } else if (lang === 'fr') {
    parts.push(name ? `Bonjour ${name}.` : 'Bonjour.');
    parts.push("C'est l'heure de votre médicament.");
    meds.forEach((m) => {
      const food = foodPhrase(m.food, lang);
      parts.push(`Prenez ${doseText(m.doseAmount, m.unit, lang)} de ${nameFor(m, lang)}${food ? ', ' + food : ''}.`);
    });
    parts.push('Ensuite, appuyez sur le bouton vert.');
    parts.push('Prenez soin de vous.');
  } else {
    parts.push(name ? `Hello ${name}.` : 'Hello.');
    parts.push("It's time for your medicine.");
    meds.forEach((m) => {
      const food = foodPhrase(m.food, lang);
      parts.push(`Take ${doseText(m.doseAmount, m.unit, lang)} of ${nameFor(m, lang)}${food ? ', ' + food : ''}.`);
    });
    parts.push('Then press the green button.');
    parts.push('Get well soon.');
  }
  return parts.join(' ');
}

/** Short notification text (people who can read get it at a glance). */
export function notificationBody(meds: Medication[], lang: Lang): string {
  return meds.map((m) => `${m.name}: ${doseLine(m, lang)}`).join('\n');
}

/** Spoken version of the leaflet summary. */
export function infoSpeech(med: Medication, lang: Lang): string {
  if (!med.info) return '';
  return med.info.spokenSummary || [med.info.purpose, med.info.howToTake].filter(Boolean).join(' ');
}
