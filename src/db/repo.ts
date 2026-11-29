/**
 * Every SQL statement the app runs lives in this file. Screens never write SQL; they call the store,
 * and the store calls these functions.
 */
import { addDays, addMinutes, dateKey, localStamp, sortTimes } from '../lib/dates';
import type { DoseStatus, Fingerprint, FoodRel, Lang, Logs, MedInfo, Medication, Settings, UnitId } from '../types';
import type { Db } from './connection';

const LANGS: Lang[] = ['dj', 'ar', 'fr', 'en'];
const UNITS: UnitId[] = ['pill', 'capsule', 'sachet', 'spoon', 'drop', 'puff', 'ml', 'injection'];
const FOODS: FoodRel[] = ['before', 'after', 'with', 'empty', 'any'];
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-[01]\d-[0-3]\d$/;

/** Dose history kept on the phone. */
export const HISTORY_DAYS = 60;

// ---------------------------------------------------------------- load

interface SettingsRow {
  setup_done: number;
  pin: string;
  ambulance_number: string;
  ai_model: string;
  subscription_until: string | null;
  full_name: string;
  language: Lang;
  speech_rate: number;
  repeat_voice: number;
  other_allergies: string;
  pharmacy_name: string;
  pharmacy_phone: string;
  opens_at: string;
  closes_at: string;
  family_name: string;
  family_phone: string;
  family_enabled: number;
  alert_after_min: number;
}

export async function loadSettings(db: Db): Promise<Settings> {
  const r = await db.first<SettingsRow>(
    `SELECT d.setup_done, d.pin, d.ambulance_number, d.ai_model, d.subscription_until,
            p.full_name, p.language, p.speech_rate, p.repeat_voice, p.other_allergies,
            ph.name AS pharmacy_name, ph.phone AS pharmacy_phone, ph.opens_at, ph.closes_at,
            f.name AS family_name, f.phone AS family_phone, f.enabled AS family_enabled, f.alert_after_min
     FROM device_settings d, patient p, pharmacy ph, family_contact f
     WHERE d.id = 1 AND p.patient_id = 1 AND ph.pharmacy_id = 1 AND f.contact_id = 1`,
  );
  if (!r) throw new Error('Settings rows are missing');
  const allergies = await db.all<{ allergy_code: string }>('SELECT allergy_code FROM patient_allergy WHERE patient_id = 1 ORDER BY allergy_code');
  return {
    lang: r.language,
    setupDone: r.setup_done === 1,
    patientName: r.full_name,
    allergies: allergies.map((a) => a.allergy_code),
    otherAllergies: r.other_allergies,
    pharmacyName: r.pharmacy_name,
    pharmacyPhone: r.pharmacy_phone,
    pharmacyOpen: r.opens_at,
    pharmacyClose: r.closes_at,
    ambulanceNumber: r.ambulance_number,
    pin: r.pin,
    speechRate: r.speech_rate,
    repeatVoice: r.repeat_voice === 1,
    aiModel: r.ai_model,
    subscriptionUntil: r.subscription_until ?? dateKey(addDays(new Date(), 30)),
    familyName: r.family_name,
    familyPhone: r.family_phone,
    familyAlerts: r.family_enabled === 1,
    familyAfterMin: r.alert_after_min,
  };
}

interface MedRow {
  id: string;
  name: string;
  spoken_name: string;
  dose_amount: number;
  unit: UnitId;
  food_rule: FoodRel;
  start_date: string;
  duration_days: number | null;
  color: string;
  photo_uri: string | null;
  voice_uri: string | null;
  note: string | null;
  created_at: string;
  body_json: string | null;
}

export async function loadMeds(db: Db): Promise<Medication[]> {
  const rows = await db.all<MedRow>(
    `SELECT t.treatment_id AS id, m.brand_name AS name, m.spoken_name, t.dose_amount, t.unit, t.food_rule,
            t.start_date, t.duration_days, m.color, m.photo_uri, t.voice_uri, t.note, t.created_at, l.body_json
     FROM treatment t
     JOIN medicine m ON m.medicine_id = t.medicine_id
     LEFT JOIN leaflet_summary l ON l.medicine_id = m.medicine_id
     ORDER BY t.created_at, t.treatment_id`,
  );
  const times = await db.all<{ treatment_id: string; time: string }>('SELECT treatment_id, time FROM dose_time ORDER BY time');
  const byMed = new Map<string, string[]>();
  for (const t of times) byMed.set(t.treatment_id, [...(byMed.get(t.treatment_id) ?? []), t.time]);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    spokenName: r.spoken_name,
    doseAmount: r.dose_amount,
    unit: r.unit,
    food: r.food_rule,
    times: sortTimes(byMed.get(r.id) ?? []),
    startDate: r.start_date,
    durationDays: r.duration_days,
    color: r.color,
    photoUri: r.photo_uri ?? undefined,
    voiceUri: r.voice_uri ?? undefined,
    note: r.note ?? undefined,
    info: r.body_json ? (JSON.parse(r.body_json) as MedInfo) : undefined,
    createdAt: r.created_at,
  }));
}

export async function loadLogs(db: Db, sinceDay: string): Promise<Logs> {
  const rows = await db.all<{ treatment_id: string; dose_date: string; dose_time: string; status: DoseStatus; confirmed_at: string }>(
    'SELECT treatment_id, dose_date, dose_time, status, confirmed_at FROM dose_log WHERE dose_date >= ?',
    [sinceDay],
  );
  const logs: Logs = {};
  for (const r of rows) {
    const day = (logs[r.dose_date] ??= {});
    const slot = (day[r.dose_time] ??= {});
    slot[r.treatment_id] = { status: r.status, at: r.confirmed_at };
  }
  return logs;
}

export async function loadState(db: Db, now: Date = new Date()) {
  const [settings, meds, logs] = await Promise.all([loadSettings(db), loadMeds(db), loadLogs(db, dateKey(addDays(now, -HISTORY_DAYS)))]);
  return { settings, meds, logs };
}

// ---------------------------------------------------------------- save

async function writeSettings(db: Db, s: Settings): Promise<void> {
  await db.run(
    'UPDATE device_settings SET setup_done = ?, pin = ?, ambulance_number = ?, ai_model = ?, subscription_until = ? WHERE id = 1',
    [s.setupDone ? 1 : 0, s.pin, s.ambulanceNumber, s.aiModel, DATE_RE.test(s.subscriptionUntil) ? s.subscriptionUntil : null],
  );
  await db.run('UPDATE patient SET full_name = ?, language = ?, speech_rate = ?, repeat_voice = ?, other_allergies = ? WHERE patient_id = 1', [
    s.patientName,
    s.lang,
    s.speechRate,
    s.repeatVoice ? 1 : 0,
    s.otherAllergies,
  ]);
  await db.run('UPDATE pharmacy SET name = ?, phone = ?, opens_at = ?, closes_at = ? WHERE pharmacy_id = 1', [
    s.pharmacyName,
    s.pharmacyPhone,
    s.pharmacyOpen,
    s.pharmacyClose,
  ]);
  await db.run('UPDATE family_contact SET name = ?, phone = ?, enabled = ?, alert_after_min = ? WHERE contact_id = 1', [
    s.familyName,
    s.familyPhone,
    s.familyAlerts ? 1 : 0,
    s.familyAfterMin,
  ]);
  await db.run('DELETE FROM patient_allergy WHERE patient_id = 1');
  for (const code of new Set(s.allergies)) {
    await db.run('INSERT OR IGNORE INTO allergy (allergy_code) VALUES (?)', [code]);
    await db.run('INSERT INTO patient_allergy (patient_id, allergy_code) VALUES (1, ?)', [code]);
  }
}

export async function saveSettings(db: Db, s: Settings): Promise<void> {
  await db.tx(() => writeSettings(db, s));
}

async function writeMed(db: Db, med: Medication): Promise<void> {
  // ON CONFLICT ... DO UPDATE, not INSERT OR REPLACE: REPLACE deletes the old row first, and the
  // ON DELETE CASCADE would then wipe this medicine's history and box fingerprints.
  await db.run(
    `INSERT INTO medicine (medicine_id, brand_name, spoken_name, color, photo_uri) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (medicine_id) DO UPDATE SET brand_name = excluded.brand_name, spoken_name = excluded.spoken_name,
       color = excluded.color, photo_uri = excluded.photo_uri`,
    [med.id, med.name, med.spokenName, med.color, med.photoUri ?? null],
  );
  const created = new Date(med.createdAt);
  await db.run(
    `INSERT INTO treatment (treatment_id, patient_id, medicine_id, dose_amount, unit, food_rule, start_date, duration_days,
                            voice_uri, note, created_at, created_local)
     VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (treatment_id) DO UPDATE SET dose_amount = excluded.dose_amount, unit = excluded.unit,
       food_rule = excluded.food_rule, start_date = excluded.start_date, duration_days = excluded.duration_days,
       voice_uri = excluded.voice_uri, note = excluded.note`,
    [
      med.id,
      med.id,
      med.doseAmount,
      med.unit,
      med.food,
      med.startDate,
      med.durationDays,
      med.voiceUri ?? null,
      med.note ?? null,
      med.createdAt,
      localStamp(isNaN(created.getTime()) ? new Date() : created),
    ],
  );
  await db.run('DELETE FROM dose_time WHERE treatment_id = ?', [med.id]);
  for (const time of new Set(med.times)) await db.run('INSERT INTO dose_time (treatment_id, time) VALUES (?, ?)', [med.id, time]);
  if (med.info) {
    const i = med.info;
    await db.run(
      `INSERT INTO leaflet_summary (medicine_id, language, confidence, source, created_at, body_json) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (medicine_id) DO UPDATE SET language = excluded.language, confidence = excluded.confidence,
         source = excluded.source, created_at = excluded.created_at, body_json = excluded.body_json`,
      [med.id, i.lang, i.confidence, i.source, i.createdAt, JSON.stringify(i)],
    );
  } else {
    await db.run('DELETE FROM leaflet_summary WHERE medicine_id = ?', [med.id]);
  }
}

/** Saves a medicine and its treatment, dose times and leaflet summary in one transaction. */
export async function upsertMed(db: Db, med: Medication): Promise<void> {
  await db.tx(() => writeMed(db, med));
}

/** Deleting the medicine cascades to its treatment, dose times, dose history, summary and fingerprints. */
export async function removeMed(db: Db, id: string): Promise<void> {
  await db.run('DELETE FROM medicine WHERE medicine_id = ?', [id]);
}

/** Records the answer for several medicines of one dose time, all or nothing. */
export async function logDoses(db: Db, day: string, slot: string, ids: string[], status: DoseStatus, at: string): Promise<void> {
  await db.tx(async () => {
    for (const id of ids) {
      // INSERT ... SELECT ... WHERE EXISTS: answers for demo medicines (not in the database) are ignored.
      await db.run(
        `INSERT INTO dose_log (treatment_id, dose_date, dose_time, status, confirmed_at)
         SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM treatment WHERE treatment_id = ?)
         ON CONFLICT (treatment_id, dose_date, dose_time) DO UPDATE SET status = excluded.status, confirmed_at = excluded.confirmed_at`,
        [id, day, slot, status, at, id],
      );
    }
  });
}

export async function pruneHistory(db: Db, now: Date = new Date()): Promise<void> {
  const cutoff = dateKey(addDays(now, -HISTORY_DAYS));
  await db.run('DELETE FROM dose_log WHERE dose_date < ?', [cutoff]);
  await db.run('DELETE FROM family_alert WHERE dose_date < ?', [cutoff]);
}

export async function resetAll(db: Db): Promise<void> {
  await db.tx(async () => {
    await db.exec(`
      DELETE FROM medicine;
      DELETE FROM family_alert;
      DELETE FROM patient;  INSERT INTO patient (patient_id) VALUES (1);
      DELETE FROM pharmacy; INSERT INTO pharmacy (pharmacy_id) VALUES (1);
      DELETE FROM device_settings; INSERT INTO device_settings (id) VALUES (1);
      DELETE FROM family_contact;  INSERT INTO family_contact (contact_id) VALUES (1);
    `);
  });
}

// ---------------------------------------------------------------- box fingerprints

export interface StoredFingerprint {
  medicineId: string;
  kind: 'box' | 'extra';
  fp: Fingerprint;
}

export async function replaceBoxFingerprint(db: Db, medicineId: string, fp: Fingerprint | null): Promise<void> {
  await db.tx(async () => {
    await db.run("DELETE FROM box_fingerprint WHERE medicine_id = ? AND kind = 'box'", [medicineId]);
    if (fp) await insertFingerprint(db, medicineId, 'box', fp);
  });
}

export async function addExtraFingerprint(db: Db, medicineId: string, fp: Fingerprint): Promise<void> {
  await insertFingerprint(db, medicineId, 'extra', fp);
}

async function insertFingerprint(db: Db, medicineId: string, kind: 'box' | 'extra', fp: Fingerprint) {
  await db.run('INSERT INTO box_fingerprint (medicine_id, kind, dhash, histogram, created_at) VALUES (?, ?, ?, ?, ?)', [
    medicineId,
    kind,
    fp.dhash,
    JSON.stringify(fp.hist.map((v) => Math.round(v * 10000) / 10000)),
    new Date().toISOString(),
  ]);
}

export async function listFingerprints(db: Db): Promise<StoredFingerprint[]> {
  const rows = await db.all<{ medicine_id: string; kind: 'box' | 'extra'; dhash: string; histogram: string }>(
    'SELECT medicine_id, kind, dhash, histogram FROM box_fingerprint ORDER BY fingerprint_id',
  );
  return rows.map((r) => ({ medicineId: r.medicine_id, kind: r.kind, fp: { dhash: r.dhash, hist: JSON.parse(r.histogram) as number[] } }));
}

/** Medicines with a box photo but no fingerprint yet (photos added before this feature existed). */
export async function medsNeedingFingerprint(db: Db): Promise<{ id: string; photoUri: string }[]> {
  return db.all<{ id: string; photoUri: string }>(
    `SELECT m.medicine_id AS id, m.photo_uri AS photoUri FROM medicine m
     WHERE m.photo_uri IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM box_fingerprint f WHERE f.medicine_id = m.medicine_id AND f.kind = 'box')`,
  );
}

export async function fingerprintCounts(db: Db): Promise<Record<string, number>> {
  const rows = await db.all<{ medicine_id: string; n: number }>('SELECT medicine_id, COUNT(*) AS n FROM box_fingerprint GROUP BY medicine_id');
  return Object.fromEntries(rows.map((r) => [r.medicine_id, r.n]));
}

// ---------------------------------------------------------------- expected doses

/**
 * Every dose that should exist between ?1 and ?2 (dates): one row per day x treatment x dose time,
 * built with a recursive CTE that generates the calendar. LEFT JOIN with dose_log then tells us
 * which ones were taken, skipped or never answered.
 */
const EXPECTED_DOSES = `
WITH RECURSIVE calendar(day) AS (
  SELECT ?1
  UNION ALL
  SELECT date(day, '+1 day') FROM calendar WHERE day < ?2
),
expected AS (
  SELECT t.treatment_id, m.brand_name, dt.time AS slot, c.day, c.day || ' ' || dt.time AS at_local, t.created_local
  FROM calendar c
  JOIN treatment t ON c.day >= t.start_date
   AND (t.duration_days IS NULL OR c.day <= date(t.start_date, '+' || (t.duration_days - 1) || ' days'))
  JOIN medicine m ON m.medicine_id = t.medicine_id
  JOIN dose_time dt ON dt.treatment_id = t.treatment_id
)`;

// ---------------------------------------------------------------- adherence report

export interface AdherenceRow {
  key: string;
  label: string;
  due: number;
  taken: number;
  skipped: number;
  missed: number;
}

export type Period = 'morning' | 'afternoon' | 'evening' | 'night';

/**
 * Last `days` days, per medicine and per time of day. A dose counts once it is answered, or once its
 * answer window (graceMin) has passed without an answer. Doses before the treatment was added are ignored.
 */
export async function adherenceReport(
  db: Db,
  { days = 30, now = new Date(), graceMin = 180 }: { days?: number; now?: Date; graceMin?: number } = {},
): Promise<{ overall: AdherenceRow; byMedicine: AdherenceRow[]; byPeriod: AdherenceRow[] }> {
  const params = [dateKey(addDays(now, -(days - 1))), dateKey(now), localStamp(now), localStamp(addMinutes(now, -graceMin))];
  const counted = `${EXPECTED_DOSES},
counted AS (
  SELECT e.*, l.status FROM expected e
  LEFT JOIN dose_log l ON l.treatment_id = e.treatment_id AND l.dose_date = e.day AND l.dose_time = e.slot
  WHERE e.at_local >= e.created_local
    AND e.at_local <= ?3
    AND (l.status IS NOT NULL OR e.at_local <= ?4)
)`;
  const totals = `COUNT(*) AS due,
    COALESCE(SUM(status = 'taken'), 0) AS taken,
    COALESCE(SUM(status = 'skipped'), 0) AS skipped,
    COALESCE(SUM(status IS NULL), 0) AS missed`;

  const byMedicine = await db.all<AdherenceRow>(
    `${counted}
     SELECT treatment_id AS key, brand_name AS label, ${totals}
     FROM counted GROUP BY treatment_id, brand_name
     ORDER BY CAST(taken AS REAL) / COUNT(*) ASC, brand_name`,
    params,
  );
  const byPeriod = await db.all<AdherenceRow>(
    `${counted}
     SELECT CASE WHEN slot < '05:00' THEN 'night' WHEN slot < '12:00' THEN 'morning'
                 WHEN slot < '17:00' THEN 'afternoon' WHEN slot < '22:00' THEN 'evening' ELSE 'night' END AS key,
            '' AS label, ${totals}
     FROM counted GROUP BY key
     ORDER BY CASE key WHEN 'morning' THEN 1 WHEN 'afternoon' THEN 2 WHEN 'evening' THEN 3 ELSE 4 END`,
    params,
  );
  const sum = (k: keyof AdherenceRow) => byMedicine.reduce((a, r) => a + (r[k] as number), 0);
  const overall: AdherenceRow = { key: 'all', label: '', due: sum('due'), taken: sum('taken'), skipped: sum('skipped'), missed: sum('missed') };
  return { overall, byMedicine, byPeriod };
}

// ---------------------------------------------------------------- family safety net

export async function familyAlertContext(db: Db) {
  return db.first<{ name: string; phone: string; enabled: number; alert_after_min: number; patient_name: string; language: Lang; setup_done: number }>(
    `SELECT f.name, f.phone, f.enabled, f.alert_after_min, p.full_name AS patient_name, p.language, d.setup_done
     FROM family_contact f, patient p, device_settings d WHERE f.contact_id = 1 AND p.patient_id = 1 AND d.id = 1`,
  );
}

export interface PendingAlert {
  day: string;
  slot: string;
  medicines: string;
}

/**
 * Dose times (today or yesterday) with at least one medicine not answered, older than afterMin minutes
 * but not older than maxAgeMin, and for which no alert was sent yet.
 */
export async function pendingFamilyAlerts(db: Db, now: Date, afterMin: number, maxAgeMin = 360): Promise<PendingAlert[]> {
  return db.all<PendingAlert>(
    `${EXPECTED_DOSES}
     SELECT e.day, e.slot, group_concat(e.brand_name, ', ') AS medicines
     FROM expected e
     LEFT JOIN dose_log l ON l.treatment_id = e.treatment_id AND l.dose_date = e.day AND l.dose_time = e.slot
     WHERE l.status IS NULL
       AND e.at_local >= e.created_local
       AND e.at_local <= ?3
       AND e.at_local >= ?4
       AND NOT EXISTS (SELECT 1 FROM family_alert a WHERE a.dose_date = e.day AND a.dose_time = e.slot)
     GROUP BY e.day, e.slot
     ORDER BY e.day, e.slot`,
    [dateKey(addDays(now, -1)), dateKey(now), localStamp(addMinutes(now, -afterMin)), localStamp(addMinutes(now, -maxAgeMin))],
  );
}

/** Reserves the alert for this dose time. Returns false if it was already sent (the UNIQUE constraint decides). */
export async function claimFamilyAlert(db: Db, a: PendingAlert, channel: 'sms' | 'composer', at: string): Promise<boolean> {
  const r = await db.run('INSERT OR IGNORE INTO family_alert (dose_date, dose_time, medicines, channel, created_at) VALUES (?, ?, ?, ?, ?)', [
    a.day,
    a.slot,
    a.medicines,
    channel,
    at,
  ]);
  return r.changes === 1;
}

/** Gives the dose time back if sending failed, so the next check can try again. */
export async function releaseFamilyAlert(db: Db, a: PendingAlert): Promise<void> {
  await db.run('DELETE FROM family_alert WHERE dose_date = ? AND dose_time = ?', [a.day, a.slot]);
}

export async function lastFamilyAlerts(db: Db, limit = 5) {
  return db.all<{ dose_date: string; dose_time: string; medicines: string; channel: string; created_at: string }>(
    'SELECT dose_date, dose_time, medicines, channel, created_at FROM family_alert ORDER BY alert_id DESC LIMIT ?',
    [limit],
  );
}

// ---------------------------------------------------------------- import from the old JSON storage

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Cleans values written by older versions of the app, so they pass the constraints. */
export function normalizeLegacySettings(p: Partial<Settings>, defaults: Settings): Settings {
  const s = { ...defaults, ...p };
  return {
    ...s,
    lang: LANGS.includes(s.lang) ? s.lang : 'dj',
    pin: /^\d{4,8}$/.test(s.pin) ? s.pin : '0000',
    speechRate: clamp(Number(s.speechRate) || 0.85, 0.3, 1.5),
    pharmacyOpen: TIME_RE.test(s.pharmacyOpen) ? s.pharmacyOpen : '09:00',
    pharmacyClose: TIME_RE.test(s.pharmacyClose) ? s.pharmacyClose : '21:00',
    allergies: (s.allergies ?? []).filter((a) => typeof a === 'string' && a.length > 0),
    familyAfterMin: clamp(Math.round(Number(s.familyAfterMin) || 30), 1, 240),
  };
}

export function normalizeLegacyMed(m: Medication, today: string): Medication {
  const dose = Number(m.doseAmount);
  const times = (m.times ?? []).filter((t) => TIME_RE.test(t));
  const created = new Date(m.createdAt);
  const duration = m.durationDays == null ? null : Math.round(Number(m.durationDays));
  return {
    ...m,
    name: (m.name ?? '').trim() || 'Medicine',
    spokenName: m.spokenName ?? '',
    doseAmount: dose > 0 && dose <= 60 ? dose : 1,
    unit: UNITS.includes(m.unit) ? m.unit : 'pill',
    food: FOODS.includes(m.food) ? m.food : 'any',
    times: times.length ? times : ['08:00'],
    startDate: DATE_RE.test(m.startDate) ? m.startDate : today,
    durationDays: duration != null && duration >= 1 && duration <= 3650 ? duration : null,
    color: m.color || '#F8FAFC',
    createdAt: isNaN(created.getTime()) ? new Date().toISOString() : m.createdAt,
    info:
      m.info && LANGS.includes(m.info.lang) && ['high', 'medium', 'low'].includes(m.info.confidence) && ['ai', 'example'].includes(m.info.source)
        ? m.info
        : undefined,
  };
}

/** One transaction: the old data is either fully imported or not at all. */
export async function importLegacy(
  db: Db,
  legacy: { settings?: Partial<Settings>; meds?: Medication[]; logs?: Logs },
  defaults: Settings,
  now: Date = new Date(),
): Promise<{ meds: number; doses: number }> {
  const today = dateKey(now);
  let doses = 0;
  const meds = (legacy.meds ?? []).filter((m) => m && typeof m.id === 'string' && m.id).map((m) => normalizeLegacyMed(m, today));
  await db.tx(async () => {
    await writeSettings(db, normalizeLegacySettings(legacy.settings ?? {}, defaults));
    for (const m of meds) await writeMed(db, m);
    for (const [day, slots] of Object.entries(legacy.logs ?? {})) {
      if (!DATE_RE.test(day)) continue;
      for (const [slot, answers] of Object.entries(slots ?? {})) {
        if (!TIME_RE.test(slot)) continue;
        for (const [id, log] of Object.entries(answers ?? {})) {
          if (log?.status !== 'taken' && log?.status !== 'skipped') continue;
          const r = await db.run(
            `INSERT OR IGNORE INTO dose_log (treatment_id, dose_date, dose_time, status, confirmed_at)
             SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM treatment WHERE treatment_id = ?)`,
            [id, day, slot, log.status, log.at || now.toISOString(), id],
          );
          doses += r.changes;
        }
      }
    }
  });
  return { meds: meds.length, doses };
}

/** True when nothing was ever saved in the database (fresh install or first start after the update). */
export async function isEmpty(db: Db): Promise<boolean> {
  const r = await db.first<{ n: number }>(
    'SELECT (SELECT COUNT(*) FROM treatment) + (SELECT setup_done FROM device_settings WHERE id = 1) AS n',
  );
  return (r?.n ?? 0) === 0;
}

