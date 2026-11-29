import type { Lang, UnitId } from '../types';

interface UnitForms {
  /** singular */
  s: string;
  /** plural */
  pl: string;
  /** dual (Arabic) */
  du?: string;
  /** grammatical gender, Arabic */
  g?: 'm' | 'f';
}

export const UNITS: { id: UnitId; icon: string; forms: Record<Lang, UnitForms> }[] = [
  {
    id: 'pill',
    icon: 'pill',
    forms: {
      dj: { s: 'حبة', pl: 'حبات', g: 'f' },
      ar: { s: 'حبة', pl: 'حبات', du: 'حبتين', g: 'f' },
      fr: { s: 'comprimé', pl: 'comprimés' },
      en: { s: 'tablet', pl: 'tablets' },
    },
  },
  {
    id: 'capsule',
    icon: 'pill-multiple',
    forms: {
      dj: { s: 'كبسولة', pl: 'كبسولات', g: 'f' },
      ar: { s: 'كبسولة', pl: 'كبسولات', du: 'كبسولتين', g: 'f' },
      fr: { s: 'gélule', pl: 'gélules' },
      en: { s: 'capsule', pl: 'capsules' },
    },
  },
  {
    id: 'sachet',
    icon: 'email-outline',
    forms: {
      dj: { s: 'صاشي', pl: 'صاشيات', g: 'm' },
      ar: { s: 'كيس', pl: 'أكياس', du: 'كيسين', g: 'm' },
      fr: { s: 'sachet', pl: 'sachets' },
      en: { s: 'sachet', pl: 'sachets' },
    },
  },
  {
    id: 'spoon',
    icon: 'silverware-spoon',
    forms: {
      dj: { s: 'معلقة', pl: 'معالق', g: 'f' },
      ar: { s: 'ملعقة', pl: 'ملاعق', du: 'ملعقتين', g: 'f' },
      fr: { s: 'cuillère', pl: 'cuillères' },
      en: { s: 'spoonful', pl: 'spoonfuls' },
    },
  },
  {
    id: 'drop',
    icon: 'water',
    forms: {
      dj: { s: 'نقطة', pl: 'نقط', g: 'f' },
      ar: { s: 'قطرة', pl: 'قطرات', du: 'قطرتين', g: 'f' },
      fr: { s: 'goutte', pl: 'gouttes' },
      en: { s: 'drop', pl: 'drops' },
    },
  },
  {
    id: 'puff',
    icon: 'spray',
    forms: {
      dj: { s: 'بخة', pl: 'بخات', g: 'f' },
      ar: { s: 'بخة', pl: 'بخات', du: 'بختين', g: 'f' },
      fr: { s: 'bouffée', pl: 'bouffées' },
      en: { s: 'puff', pl: 'puffs' },
    },
  },
  {
    id: 'ml',
    icon: 'cup-water',
    forms: {
      dj: { s: 'ميلي', pl: 'ميلي', g: 'm' },
      ar: { s: 'مل', pl: 'مل', g: 'm' },
      fr: { s: 'ml', pl: 'ml' },
      en: { s: 'ml', pl: 'ml' },
    },
  },
  {
    id: 'injection',
    icon: 'needle',
    forms: {
      dj: { s: 'إبرة', pl: 'إبرات', g: 'f' },
      ar: { s: 'حقنة', pl: 'حقن', du: 'حقنتين', g: 'f' },
      fr: { s: 'injection', pl: 'injections' },
      en: { s: 'injection', pl: 'injections' },
    },
  },
];

export const unitById = (id: UnitId) => UNITS.find((u) => u.id === id) ?? UNITS[0];
