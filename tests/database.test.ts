// The on-phone SQLite database: schema, constraints, transactions, cascades, import and the SQL report.
// Runs the app's real SQL on Node's built-in SQLite (tests/stubs/expo-sqlite.js).
import { type Db, migrate, openDatabase } from '../src/db/connection';
import * as repo from '../src/db/repo';
import { SCHEMA_VERSION } from '../src/db/schema';
import { defaultSettings } from '../src/store/useStore';
import type { Medication } from '../src/types';
import { equal, ok, runAll, test } from './harness';

const fresh = () => openDatabase(':memory:');

function med(id: string, over: Partial<Medication> = {}): Medication {
  return {
    id,
    name: `Medicine ${id}`,
    spokenName: '',
    doseAmount: 1,
    unit: 'pill',
    food: 'after',
    times: ['08:00', '20:00'],
    startDate: '2026-11-01',
    durationDays: null,
    color: '#F8FAFC',
    createdAt: new Date(2026, 10, 1, 7, 0).toISOString(),
    ...over,
  };
}

async function rejects(fn: () => Promise<unknown>): Promise<boolean> {
  try {
    await fn();
    return false;
  } catch {
    return true;
  }
}

const count = async (db: Db, table: string) => (await db.first<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))!.n;

test('schema: 13 tables created, version stored, migrating again changes nothing', async () => {
  const db = await fresh();
  const tables = await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
  equal(tables.length, 13, 'table count');
  equal((await db.first<{ user_version: number }>('PRAGMA user_version'))!.user_version, SCHEMA_VERSION, 'user_version');
  await migrate(db);
  equal(await count(db, 'patient'), 1, 'still one patient row');
  equal((await db.first<{ foreign_keys: number }>('PRAGMA foreign_keys'))!.foreign_keys, 1, 'foreign keys on');
});

test('constraints refuse impossible values (dose, time, unit, language, PIN, status)', async () => {
  const db = await fresh();
  await repo.upsertMed(db, med('a'));
  ok(await rejects(() => repo.upsertMed(db, med('b', { doseAmount: -1 }))), 'negative dose');
  ok(await rejects(() => repo.upsertMed(db, med('c', { doseAmount: 500 }))), 'dose of 500 tablets');
  ok(await rejects(() => repo.upsertMed(db, med('d', { times: ['25:00'] }))), 'time 25:00');
  ok(await rejects(() => repo.upsertMed(db, med('e', { unit: 'bucket' as never }))), 'unknown unit');
  ok(await rejects(() => db.run("UPDATE patient SET language = 'de'")), 'unknown language');
  ok(await rejects(() => db.run("UPDATE device_settings SET pin = 'abcd'")), 'PIN with letters');
  ok(await rejects(() => db.run("INSERT INTO dose_log VALUES ('a', '2026-11-02', '08:00', 'maybe', 'x')")), 'dose status');
  ok(await rejects(() => db.run("INSERT INTO dose_log VALUES ('ghost', '2026-11-02', '08:00', 'taken', 'x')")), 'dose for a treatment that does not exist');
  equal(await count(db, 'treatment'), 1, 'only the valid medicine was saved');
});

test('a failed save leaves nothing half-written (transaction rollback)', async () => {
  const db = await fresh();
  ok(await rejects(() => repo.upsertMed(db, med('x', { times: ['08:00', '99:99'] }))), 'bad second time');
  equal(await count(db, 'medicine'), 0, 'no medicine row');
  equal(await count(db, 'treatment'), 0, 'no treatment row');
  equal(await count(db, 'dose_time'), 0, 'no dose time row');
});

test('medicine round trip: times sorted, leaflet summary kept as validated JSON', async () => {
  const db = await fresh();
  const info = {
    name: 'Doliprane', activeIngredients: ['paracétamol'], purpose: 'Pain', howToTake: '1 tablet', warnings: ['No alcohol'], sideEffects: [], stopAndCall: [],
    allergyAlert: null, spokenSummary: '...', confidence: 'high' as const, lang: 'fr' as const, source: 'ai' as const, createdAt: '2026-11-02T10:00:00Z',
  };
  await repo.upsertMed(db, med('a', { name: 'Doliprane 1000 mg', spokenName: 'دوليبران', times: ['20:00', '08:00', '14:00'], durationDays: 5, info }));
  const [m] = await repo.loadMeds(db);
  equal(m.times, ['08:00', '14:00', '20:00'], 'times');
  equal(m.spokenName, 'دوليبران', 'spoken name');
  equal(m.durationDays, 5, 'duration');
  equal(m.info?.warnings, ['No alcohol'], 'leaflet summary');
});

test('editing a medicine keeps its dose history and box photos (UPSERT, not REPLACE)', async () => {
  const db = await fresh();
  await repo.upsertMed(db, med('a'));
  await repo.logDoses(db, '2026-11-02', '08:00', ['a'], 'taken', 'x');
  await repo.replaceBoxFingerprint(db, 'a', { dhash: '00ff00ff00ff00ff', hist: new Array(27).fill(1 / 27) });
  await repo.upsertMed(db, med('a', { doseAmount: 2, times: ['09:00'] }));
  equal(await count(db, 'dose_log'), 1, 'history kept');
  equal(await count(db, 'box_fingerprint'), 1, 'fingerprint kept');
  equal((await repo.loadMeds(db))[0].doseAmount, 2, 'dose updated');
});

test('deleting a medicine cascades to times, history, summary and fingerprints', async () => {
  const db = await fresh();
  await repo.upsertMed(db, med('a'));
  await repo.logDoses(db, '2026-11-02', '08:00', ['a'], 'taken', 'x');
  await repo.addExtraFingerprint(db, 'a', { dhash: '0123456789abcdef', hist: new Array(27).fill(1 / 27) });
  await repo.removeMed(db, 'a');
  for (const table of ['treatment', 'dose_time', 'dose_log', 'box_fingerprint']) equal(await count(db, table), 0, table);
});

test('dose answers: unknown medicines ignored, a second answer updates the first', async () => {
  const db = await fresh();
  await repo.upsertMed(db, med('a'));
  await repo.logDoses(db, '2026-11-02', '08:00', ['a', 'demo-medicine'], 'skipped', 't1');
  await repo.logDoses(db, '2026-11-02', '08:00', ['a'], 'taken', 't2');
  const logs = await repo.loadLogs(db, '2026-11-01');
  equal(logs['2026-11-02']['08:00'].a, { status: 'taken', at: 't2' }, 'answer updated');
  equal(await count(db, 'dose_log'), 1, 'one row');
});

test('settings round trip, including allergies and the family contact', async () => {
  const db = await fresh();
  const s = { ...defaultSettings(), patientName: 'Fatima', lang: 'fr' as const, allergies: ['penicillin', 'iodine'], familyPhone: '0600000000', familyAlerts: true, familyAfterMin: 60, setupDone: true };
  await repo.saveSettings(db, s);
  const back = await repo.loadSettings(db);
  equal(back.patientName, 'Fatima', 'name');
  equal(back.lang, 'fr', 'language');
  equal(back.allergies, ['iodine', 'penicillin'], 'allergies');
  equal([back.familyAlerts, back.familyAfterMin], [true, 60], 'family');
});

test('import from the old JSON storage: one transaction, odd values cleaned, orphan history dropped', async () => {
  const db = await fresh();
  ok(await repo.isEmpty(db), 'empty before');
  const legacy = {
    settings: { patientName: 'Fatima', setupDone: true, pin: 'abc', speechRate: 9, allergies: ['penicillin'] },
    meds: [med('a', { times: ['08:00', 'bad'] }), med('b', { doseAmount: 0, unit: 'cup' as never })],
    logs: { '2026-11-02': { '08:00': { a: { status: 'taken' as const, at: 'x' }, deleted: { status: 'taken' as const, at: 'x' } } } },
  };
  const r = await repo.importLegacy(db, legacy, defaultSettings());
  equal(r, { meds: 2, doses: 1 }, 'imported counts');
  const s = await repo.loadSettings(db);
  equal([s.pin, s.speechRate, s.setupDone], ['0000', 1.5, true], 'cleaned settings');
  const meds = await repo.loadMeds(db);
  equal(meds.find((m) => m.id === 'a')?.times, ['08:00'], 'bad time removed');
  equal([meds[1].doseAmount, meds[1].unit], [1, 'pill'], 'bad dose and unit fixed');
  ok(!(await repo.isEmpty(db)), 'not empty after');
});

// ------------------------------------------------------------------ SQL adherence report
// Treatment a: 08:00 and 20:00 since Nov 1. Treatment b: 14:00, 3-day course from Nov 3.
// "Now" is Nov 5, 21:00. The report covers Nov 1 to Nov 5.
async function reportDb() {
  const db = await fresh();
  await repo.upsertMed(db, med('a', { name: 'Amlor 5 mg', createdAt: new Date(2026, 10, 1, 7, 0).toISOString() }));
  await repo.upsertMed(db, med('b', { name: 'Brufen 400 mg', times: ['14:00'], startDate: '2026-11-03', durationDays: 3, createdAt: new Date(2026, 10, 3, 9, 0).toISOString() }));
  for (const day of ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05']) await repo.logDoses(db, day, '08:00', ['a'], 'taken', 'x');
  await repo.logDoses(db, '2026-11-01', '20:00', ['a'], 'taken', 'x');
  await repo.logDoses(db, '2026-11-02', '20:00', ['a'], 'skipped', 'x');
  await repo.logDoses(db, '2026-11-03', '14:00', ['b'], 'taken', 'x');
  await repo.logDoses(db, '2026-11-04', '14:00', ['b'], 'taken', 'x');
  return db;
}
const NOW = new Date(2026, 10, 5, 21, 0);

test('SQL report per medicine: expected doses come from the calendar CTE, missed = never answered', async () => {
  const db = await reportDb();
  const r = await repo.adherenceReport(db, { days: 5, now: NOW });
  const a = r.byMedicine.find((x) => x.key === 'a')!;
  // a: 5 mornings + evenings of Nov 1-4 (Nov 5 20:00 is only 1 h old and unanswered, so not counted yet).
  equal([a.due, a.taken, a.skipped, a.missed], [9, 6, 1, 2], 'Amlor');
  const b = r.byMedicine.find((x) => x.key === 'b')!;
  equal([b.due, b.taken, b.missed], [3, 2, 1], 'Brufen: 3-day course, last day missed');
  equal(r.byMedicine[0].key, 'a', 'weakest medicine listed first');
  equal([r.overall.due, r.overall.taken], [12, 8], 'overall');
});

test('SQL report per time of day finds the weak moment (evening)', async () => {
  const db = await reportDb();
  const r = await repo.adherenceReport(db, { days: 5, now: NOW });
  const by = Object.fromEntries(r.byPeriod.map((p) => [p.key, `${p.taken}/${p.due}`]));
  equal(by, { morning: '5/5', afternoon: '2/3', evening: '1/4' }, 'periods');
});

test('SQL report ignores doses before the treatment was added', async () => {
  const db = await fresh();
  // Added on Nov 5 at 10:00: the 08:00 dose that day was never expected.
  await repo.upsertMed(db, med('a', { startDate: '2026-11-05', createdAt: new Date(2026, 10, 5, 10, 0).toISOString() }));
  const r = await repo.adherenceReport(db, { days: 1, now: new Date(2026, 10, 5, 23, 30) });
  equal(r.overall.due, 1, 'only the 20:00 dose');
});

// ------------------------------------------------------------------ family alerts in SQL
test('family alert: an unanswered dose older than the delay is found, an answered one is not', async () => {
  const db = await fresh();
  await repo.upsertMed(db, med('a', { name: 'Amlor 5 mg', times: ['08:00'] }));
  await repo.upsertMed(db, med('b', { name: 'Doliprane', times: ['08:00', '12:00'] }));
  await repo.logDoses(db, '2026-11-05', '08:00', ['a'], 'taken', 'x');
  const at = (h: number, m: number) => new Date(2026, 10, 5, h, m);
  equal(await repo.pendingFamilyAlerts(db, at(8, 20), 30), [], 'too early');
  const p = await repo.pendingFamilyAlerts(db, at(8, 31), 30);
  equal(p, [{ day: '2026-11-05', slot: '08:00', medicines: 'Doliprane' }], 'Doliprane missed at 08:00');
  await repo.logDoses(db, '2026-11-05', '08:00', ['b'], 'taken', 'x');
  equal(await repo.pendingFamilyAlerts(db, at(8, 40), 30), [], 'answered: nothing to send');
});

test('family alert: the UNIQUE constraint allows one SMS per dose time; a failed send can retry', async () => {
  const db = await fresh();
  await repo.upsertMed(db, med('a', { times: ['08:00'] }));
  const [p] = await repo.pendingFamilyAlerts(db, new Date(2026, 10, 5, 9, 0), 30);
  ok(await repo.claimFamilyAlert(db, p, 'sms', 'x'), 'first claim');
  ok(!(await repo.claimFamilyAlert(db, p, 'sms', 'x')), 'second claim refused');
  equal(await repo.pendingFamilyAlerts(db, new Date(2026, 10, 5, 9, 5), 30), [], 'no longer pending');
  await repo.releaseFamilyAlert(db, p);
  equal((await repo.pendingFamilyAlerts(db, new Date(2026, 10, 5, 9, 6), 30)).length, 1, 'pending again after release');
});

test('family alert: no message for doses older than 6 hours (phone was off)', async () => {
  const db = await fresh();
  await repo.upsertMed(db, med('a', { times: ['08:00'] }));
  equal(await repo.pendingFamilyAlerts(db, new Date(2026, 10, 5, 15, 0), 30), [], 'too old');
});

export default runAll;
