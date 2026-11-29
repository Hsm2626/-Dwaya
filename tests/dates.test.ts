// Treatment dates and the daily plan: which doses are due, missed or done.
import { test, equal, runAll } from './harness';
import { dateKey, daysLeft, endKey, isActiveOn, isOpenNow, nextSlot, slotsForDay } from '../src/lib/dates';
import { demoMeds } from '../src/data/examples';

const [dol] = demoMeds('dj');
const at = (h: number, m: number) => new Date(2026, 10, 23, h, m);
const today = dateKey(at(10, 0));
const med = { ...dol, startDate: today, durationDays: 5, times: ['08:00', '14:00', '20:00'] };
const taken = (times: string[]) => ({ [today]: Object.fromEntries(times.map((t) => [t, { [med.id]: { status: 'taken' as const, at: '' } }])) });

test('a 5-day course ends on day 5', () => equal(endKey(med), '2026-11-27'));
test('the course is active on its last day', () => equal(isActiveOn(med, '2026-11-27'), true));
test('the course is inactive the day after', () => equal(isActiveOn(med, '2026-11-28'), false));
test('days left on the first day', () => equal(daysLeft(med, today), 5));
test('at 10:00 the 08:00 dose is still due', () => equal(slotsForDay([med], {}, today, at(10, 0)).map((s) => s.state), ['due', 'upcoming', 'upcoming']));
test('after 3 hours a dose counts as missed', () => equal(slotsForDay([med], {}, today, at(11, 30)).map((s) => s.state), ['missed', 'upcoming', 'upcoming']));
test('a taken dose is marked done', () => equal(slotsForDay([med], taken(['08:00']), today, at(11, 30)).map((s) => s.state), ['done', 'upcoming', 'upcoming']));
test('the next dose after 08:00 is 14:00', () => equal(nextSlot([med], taken(['08:00']), at(11, 30))?.slot.time, '14:00'));
test('after the last dose, the next one is tomorrow morning', () => {
  const n = nextSlot([med], taken(['08:00', '14:00', '20:00']), at(23, 30));
  equal([n?.day, n?.slot.time], ['2026-11-24', '08:00']);
});
test('pharmacy closed at 22:00 when it closes at 21:00', () => equal(isOpenNow('09:00', '21:00', new Date(2026, 1, 1, 22, 0)), false));
test('pharmacy open after midnight when it closes at 02:00', () => equal(isOpenNow('20:00', '02:00', new Date(2026, 1, 1, 1, 0)), true));

export default runAll;
