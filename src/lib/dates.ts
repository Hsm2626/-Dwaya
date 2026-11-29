import type { Logs, Medication } from '../types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Local date as "YYYY-MM-DD". */
export function dateKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local date and time as "YYYY-MM-DD HH:MM". Sorts correctly as text, which the SQL queries rely on. */
export function localStamp(d: Date = new Date()): string {
  return `${dateKey(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function addMinutes(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 60_000);
}

export function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
}

export function daysBetween(fromKey: string, toKey: string): number {
  const a = parseKey(fromKey).getTime();
  const b = parseKey(toKey).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function hm(time: string): { hour: number; minute: number } {
  const [h, m] = time.split(':').map(Number);
  return { hour: h || 0, minute: m || 0 };
}

export function toTime(hour: number, minute: number): string {
  return `${pad(hour)}:${pad(minute)}`;
}

export function minutesOf(time: string): number {
  const { hour, minute } = hm(time);
  return hour * 60 + minute;
}

export function nowMinutes(d: Date = new Date()): number {
  return d.getHours() * 60 + d.getMinutes();
}

export function sortTimes(times: string[]): string[] {
  return [...new Set(times)].sort((a, b) => minutesOf(a) - minutesOf(b));
}

/** Last day key on which the medicine is taken, or null if ongoing. */
export function endKey(med: Medication): string | null {
  if (med.durationDays == null) return null;
  return dateKey(addDays(parseKey(med.startDate), Math.max(1, med.durationDays) - 1));
}

export function isActiveOn(med: Medication, day: string): boolean {
  if (day < med.startDate) return false;
  const end = endKey(med);
  return end == null || day <= end;
}

export function daysLeft(med: Medication, today: string = dateKey()): number | null {
  const end = endKey(med);
  if (end == null) return null;
  return daysBetween(today, end) + 1;
}

export type SlotState = 'done' | 'due' | 'missed' | 'upcoming';

export interface Slot {
  time: string;
  meds: Medication[];
  state: SlotState;
  /** meds in this slot that still need an answer */
  pending: Medication[];
}

/** A dose stays "due" for this many minutes, then counts as missed. */
export const DUE_WINDOW_MIN = 180;

export function slotsForDay(meds: Medication[], logs: Logs, day: string, now: Date = new Date()): Slot[] {
  const active = meds.filter((m) => isActiveOn(m, day));
  const times = sortTimes(active.flatMap((m) => m.times));
  const today = dateKey(now);
  return times.map((time) => {
    const inSlot = active.filter((m) => m.times.includes(time));
    const answered = logs[day]?.[time] ?? {};
    const pending = inSlot.filter((m) => !answered[m.id]);
    let state: SlotState;
    if (pending.length === 0) state = 'done';
    else if (day < today) state = 'missed';
    else if (day > today) state = 'upcoming';
    else {
      const diff = nowMinutes(now) - minutesOf(time);
      state = diff < 0 ? 'upcoming' : diff <= DUE_WINDOW_MIN ? 'due' : 'missed';
    }
    return { time, meds: inSlot, state, pending };
  });
}

/** The slot to show on the home screen: something due now, else the next upcoming one (today or tomorrow). */
export function nextSlot(meds: Medication[], logs: Logs, now: Date = new Date()): { day: string; slot: Slot } | null {
  const today = dateKey(now);
  const todays = slotsForDay(meds, logs, today, now);
  const due = todays.find((s) => s.state === 'due');
  if (due) return { day: today, slot: due };
  const up = todays.find((s) => s.state === 'upcoming');
  if (up) return { day: today, slot: up };
  for (let i = 1; i <= 7; i++) {
    const day = dateKey(addDays(now, i));
    const s = slotsForDay(meds, logs, day, now).find((x) => x.state === 'upcoming');
    if (s) return { day, slot: s };
  }
  return null;
}

/** Pharmacy open check; handles closing after midnight. */
export function isOpenNow(open: string, close: string, now: Date = new Date()): boolean {
  const o = minutesOf(open);
  const c = minutesOf(close);
  const n = nowMinutes(now);
  if (o === c) return true;
  return o < c ? n >= o && n < c : n >= o || n < c;
}
