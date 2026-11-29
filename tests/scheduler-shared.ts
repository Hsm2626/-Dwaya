// Shared scenario for the scheduler tests on Android and iPhone.
import { rescheduleAll } from '../src/lib/notifications';
import { dateKey } from '../src/lib/dates';
// In tests this import is the fake in tests/stubs/notifications.js (see tests/run.mjs).
import * as N from 'expo-notifications';

export async function scheduleScenario() {
  (N as any).__scheduled.length = 0;
  const today = dateKey(new Date());
  const base = { color: '#0F766E', createdAt: new Date().toISOString(), startDate: today, unit: 'pill', food: 'after', doseAmount: 1 };
  // 3 short courses, 3 doses a day for 20 days (about 180 alarms), plus one long-term medicine
  const meds: any[] = [0, 1, 2].map((i) => ({ ...base, id: 'm' + i, name: 'Med ' + i, spokenName: 'med', times: ['08:00', '14:00', '21:00'], durationDays: 20 }));
  meds.push({ ...base, id: 'lt', name: 'Long term', spokenName: 'long', food: 'any', times: ['10:00'], durationDays: null });
  await rescheduleAll(meds, {}, 'dj');
  const all = (N as any).__scheduled as { trigger: { type: string; date?: Date } }[];
  const oneOff = all.filter((n) => n.trigger.type === 'date').map((n) => n.trigger.date!.getTime());
  return { total: all.length, daily: all.filter((n) => n.trigger.type === 'daily').length, oneOff };
}
