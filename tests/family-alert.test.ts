// Family safety net, end to end: real SQL (Node SQLite) + a fake Android SMS module (tests/stubs/expo.js).
import { getDb } from '../src/db/connection';
import * as repo from '../src/db/repo';
import { checkFamilyAlerts, familyMessage } from '../src/lib/familyAlert';
import { defaultSettings } from '../src/store/useStore';
import { equal, ok, runAll, test } from './harness';

const g = globalThis as unknown as { __SMS_ENABLED?: boolean; __SMS_PERMISSION?: boolean; __SMS_FAIL?: boolean; __SMS_OUTBOX?: { phone: string; message: string }[]; __OPENED_URLS?: string[] };
const at = (day: number, h: number, m: number) => new Date(2026, 10, day, h, m);
const PHONE = '+212600000000';

async function setup(enabled = true) {
  const db = await getDb();
  await repo.saveSettings(db, { ...defaultSettings(), setupDone: true, patientName: 'فاطمة', lang: 'dj', familyName: 'Youssef', familyPhone: PHONE, familyAlerts: enabled, familyAfterMin: 30 });
  return db;
}

test('a dose not confirmed after 30 minutes sends one SMS to the relative, only once', async () => {
  const db = await setup();
  await repo.upsertMed(db, {
    id: 'a', name: 'Doliprane 1000 mg', spokenName: 'دوليبران', doseAmount: 1, unit: 'pill', food: 'after', times: ['08:00', '12:00', '16:00', '20:00'],
    startDate: '2026-11-01', durationDays: null, color: '#fff', createdAt: at(1, 7, 0).toISOString(),
  });
  g.__SMS_ENABLED = true;
  g.__SMS_PERMISSION = true;
  equal((await checkFamilyAlerts({ now: at(5, 8, 20) })).sent, 0, 'not yet at 08:20');
  equal(await checkFamilyAlerts({ now: at(5, 8, 31) }), { sent: 1, pending: 1 }, 'sent at 08:31');
  equal(g.__SMS_OUTBOX?.length, 1, 'one message');
  equal(g.__SMS_OUTBOX?.[0].phone, PHONE, 'to the relative');
  ok(g.__SMS_OUTBOX![0].message.includes('08:00') && g.__SMS_OUTBOX![0].message.includes('Doliprane'), 'says the time and the medicine');
  equal((await checkFamilyAlerts({ now: at(5, 8, 45) })).sent, 0, 'not sent twice');
});

test('a confirmed dose sends nothing', async () => {
  const db = await getDb();
  await repo.logDoses(db, '2026-11-05', '12:00', ['a'], 'taken', 'x');
  equal(await checkFamilyAlerts({ now: at(5, 12, 40) }), { sent: 0, pending: 0 }, 'nothing pending');
});

test('if sending fails (no signal), the alert is released and the next check sends it', async () => {
  g.__SMS_FAIL = true;
  equal((await checkFamilyAlerts({ now: at(5, 16, 31) })).sent, 0, 'failed');
  g.__SMS_FAIL = false;
  equal((await checkFamilyAlerts({ now: at(5, 16, 32) })).sent, 1, 'retried');
  equal(g.__SMS_OUTBOX?.length, 2, 'two messages in total');
});

test('without the native SMS module: nothing in the background, the SMS app opens when the app is open', async () => {
  g.__SMS_ENABLED = false;
  equal(await checkFamilyAlerts({ now: at(5, 20, 31) }), { sent: 0, pending: 1 }, 'background: cannot send');
  equal((await checkFamilyAlerts({ now: at(5, 20, 32), foreground: true })).sent, 1, 'foreground: SMS app opened');
  const url = g.__OPENED_URLS?.at(-1) ?? '';
  ok(url.startsWith(`sms:${PHONE}?body=`), 'sms: link with number');
  ok(decodeURIComponent(url).includes('20:00'), 'message filled in');
  const last = await repo.lastFamilyAlerts(await getDb(), 1);
  equal(last[0].channel, 'composer', 'recorded as composer');
});

test('safety net switched off: no message', async () => {
  await setup(false);
  g.__SMS_ENABLED = true;
  equal(await checkFamilyAlerts({ now: at(6, 8, 31) }), { sent: 0, pending: 0 }, 'off');
});

test('the message, in the 4 languages, names the patient, the time and the medicines', () => {
  ok(familyMessage('dj', 'فاطمة', '08:00', 'Doliprane').includes('فاطمة'), 'Darija');
  ok(familyMessage('ar', 'فاطمة', '08:00', 'Doliprane').includes('08:00'), 'Arabic');
  ok(familyMessage('fr', 'Fatima', '08:00', 'Doliprane').includes('Doliprane'), 'French');
  equal(familyMessage('en', '', '20:00', 'Amlor'), 'Dwaya: the patient has not confirmed the 20:00 dose (Amlor). Please give them a call.', 'English, no name');
});

export default runAll;
