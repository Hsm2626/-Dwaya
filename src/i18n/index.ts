import { I18nManager, type TextStyle, type ViewStyle } from 'react-native';

import { useStore } from '../store/useStore';
import type { Lang } from '../types';
import { MONTHS, type StringKey, WEEKDAYS } from './strings';

import { translate } from './translate';

export { translate };

export const isRtlLang = (lang: Lang) => lang === 'dj' || lang === 'ar';

/**
 * Layout helpers that work whatever the phone's own direction is.
 * The app chooses its direction from the selected language, so when the phone
 * is already right-to-left (Arabic system language) we must not flip twice.
 */
// react-native-web has no I18nManager.isRTL property, so fall back to false there.
const NATIVE_RTL: boolean = !!(I18nManager.isRTL ?? I18nManager.getConstants?.().isRTL);

export function directionHelpers(rtl: boolean) {
  const same = rtl === NATIVE_RTL;
  const row: ViewStyle['flexDirection'] = same ? 'row' : 'row-reverse';
  const textStart: TextStyle['textAlign'] = same ? 'left' : 'right';
  const textEnd: TextStyle['textAlign'] = same ? 'right' : 'left';
  const alignStart: ViewStyle['alignItems'] = same ? 'flex-start' : 'flex-end';
  const alignEnd: ViewStyle['alignItems'] = same ? 'flex-end' : 'flex-start';
  // Always left-to-right (number steppers, clocks), whatever the language.
  const ltrRow: ViewStyle['flexDirection'] = NATIVE_RTL ? 'row-reverse' : 'row';
  return { row, ltrRow, textStart, textEnd, alignStart, alignEnd, writingDirection: (rtl ? 'rtl' : 'ltr') as TextStyle['writingDirection'] };
}

export function formatDate(lang: Lang, key: string | Date, withWeekday = true): string {
  const d = typeof key === 'string' ? new Date(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) : key;
  const wd = WEEKDAYS[lang][d.getDay()];
  const mo = MONTHS[lang][d.getMonth()];
  const day = d.getDate();
  if (lang === 'en') return withWeekday ? `${wd}, ${mo} ${day}` : `${mo} ${day}`;
  return withWeekday ? `${wd} ${day} ${mo}` : `${day} ${mo}`;
}

export function useI18n() {
  const lang = useStore((s) => s.settings.lang);
  const rtl = isRtlLang(lang);
  const dir = directionHelpers(rtl);
  const t = (key: StringKey, vars?: Record<string, string | number>) => translate(lang, key, vars);
  return { lang, rtl, t, dir, formatDate: (k: string | Date, wd = true) => formatDate(lang, k, wd) };
}
