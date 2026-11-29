import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { type Db, getDb, serial } from '../db/connection';
import * as repo from '../db/repo';
import { fingerprintFromUri } from '../lib/boxImage';
import { type BootInfo, beginBoot, enterBackfill, markBootOk } from '../lib/crashGuard';
import { addDays, dateKey } from '../lib/dates';
import type { DoseStatus, Logs, Medication, Settings } from '../types';

/**
 * SQLite (src/db) is the source of truth. This store keeps a copy in memory so screens render
 * instantly; every change is applied here first, then written to the database in order.
 */

/** Empty on purpose: the pharmacist types the pharmacy's own number during Setup. */
export const DEFAULT_PHARMACY_PHONE = '';
export const DEFAULT_AMBULANCE = '141';
/** Where versions before the database kept everything, as one JSON document. */
export const LEGACY_KEY = 'dwaya-store-v1';

export const defaultSettings = (): Settings => ({
  lang: 'dj',
  setupDone: false,
  patientName: '',
  allergies: [],
  otherAllergies: '',
  pharmacyName: '',
  pharmacyPhone: DEFAULT_PHARMACY_PHONE,
  pharmacyOpen: '09:00',
  pharmacyClose: '21:00',
  ambulanceNumber: DEFAULT_AMBULANCE,
  pin: '0000',
  speechRate: 0.85,
  repeatVoice: true,
  aiModel: '',
  subscriptionUntil: dateKey(addDays(new Date(), 30)),
  familyName: '',
  familyPhone: '',
  familyAlerts: false,
  familyAfterMin: 30,
});

interface State {
  hydrated: boolean;
  /** Last database error, shown in Settings so a problem is never silent. */
  dbError: string | null;
  settings: Settings;
  meds: Medication[];
  logs: Logs;
  /** Pharmacist unlock, kept in memory only. */
  unlockedUntil: number;
  /** Bumped after each saved dose answer, so the SQL report can refresh. */
  dataVersion: number;
  /** How this start went (crash guard). In safe mode, optional start-up work is skipped. */
  boot: BootInfo | null;

  init: () => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => void;
  upsertMed: (med: Medication) => void;
  removeMed: (id: string) => void;
  addMeds: (meds: Medication[]) => void;
  logDose: (day: string, slot: string, medIds: string[], status: DoseStatus) => void;
  unlock: (minutes?: number) => void;
  lock: () => void;
  resetAll: () => void;
}

/** Queues a database write. Errors are logged and kept in dbError. */
function write(label: string, fn: (db: Db) => Promise<void>): Promise<void> {
  return serial(async () => fn(await getDb())).then(
    () => useStore.setState((s) => ({ dataVersion: s.dataVersion + 1 })),
    (e: unknown) => {
      console.warn(`db ${label}`, e);
      useStore.setState({ dbError: `${label}: ${e instanceof Error ? e.message : String(e)}` });
    },
  );
}

/** Computes and saves the box fingerprint for "Show me the box". */
async function saveFingerprint(medId: string, photoUri: string | undefined): Promise<void> {
  try {
    const fp = photoUri ? await fingerprintFromUri(photoUri) : null;
    await write('fingerprint', (db) => repo.replaceBoxFingerprint(db, medId, fp));
  } catch (e) {
    console.warn('fingerprint', e);
  }
}

/** Fingerprints are computed one photo at a time, never in parallel (photos are large). */
let fingerprintQueue: Promise<void> = Promise.resolve();
function refreshFingerprint(medId: string, photoUri: string | undefined) {
  fingerprintQueue = fingerprintQueue.then(() => saveFingerprint(medId, photoUri));
}

/**
 * After the first screen: fingerprints for box photos saved before this feature existed, one by one.
 * Skipped in safe mode, and switched off for good if a previous start crashed during this step.
 */
async function afterStart(boot: BootInfo) {
  await new Promise((r) => setTimeout(r, 6000));
  if (!boot.previousCrashed && !boot.backfillDisabled) {
    try {
      const todo = await repo.medsNeedingFingerprint(await getDb());
      if (todo.length) {
        await enterBackfill();
        for (const m of todo) await saveFingerprint(m.id, m.photoUri);
      }
    } catch (e) {
      console.warn('backfill', e);
    }
  }
  await markBootOk();
}

/** First start after the update: move the old JSON document into the database, in one transaction. */
async function importFromOldVersion(db: Db): Promise<void> {
  const raw = await AsyncStorage.getItem(LEGACY_KEY);
  if (!raw) return;
  if (await repo.isEmpty(db)) {
    const parsed = JSON.parse(raw) as { state?: { settings?: Partial<Settings>; meds?: Medication[]; logs?: Logs } };
    await repo.importLegacy(db, parsed.state ?? {}, defaultSettings());
  }
  await AsyncStorage.removeItem(LEGACY_KEY);
}

export const useStore = create<State>()((set, get) => ({
  hydrated: false,
  dbError: null,
  settings: defaultSettings(),
  meds: [],
  logs: {},
  unlockedUntil: 0,
  dataVersion: 0,
  boot: null,

  init: async () => {
    if (get().hydrated) return;
    const boot = await beginBoot();
    set({ boot });
    afterStart(boot);
    try {
      const db = await getDb();
      await serial(() => importFromOldVersion(db));
      await serial(() => repo.pruneHistory(db));
      const data = await repo.loadState(db);
      set({ ...data, hydrated: true });
    } catch (e) {
      console.warn('db init', e);
      // Never show an empty app to a patient who has medicines: fall back to the old saved copy.
      let fallback: Partial<State> = {};
      try {
        const raw = await AsyncStorage.getItem(LEGACY_KEY);
        const st = raw ? (JSON.parse(raw) as { state?: { settings?: Partial<Settings>; meds?: Medication[]; logs?: Logs } }).state : undefined;
        if (st) fallback = { settings: { ...defaultSettings(), ...st.settings }, meds: st.meds ?? [], logs: st.logs ?? {} };
      } catch {}
      set({ ...fallback, hydrated: true, dbError: `init: ${e instanceof Error ? e.message : String(e)}` });
    }
  },

  updateSettings: (patch) => {
    set((s) => ({ settings: { ...s.settings, ...patch } }));
    write('settings', (db) => repo.saveSettings(db, get().settings));
  },

  upsertMed: (med) => {
    const before = get().meds.find((m) => m.id === med.id);
    set((s) => ({ meds: before ? s.meds.map((m) => (m.id === med.id ? med : m)) : [...s.meds, med] }));
    write('medicine', (db) => repo.upsertMed(db, med));
    if (med.photoUri !== before?.photoUri) refreshFingerprint(med.id, med.photoUri);
  },

  removeMed: (id) => {
    set((s) => ({ meds: s.meds.filter((m) => m.id !== id) }));
    write('delete medicine', (db) => repo.removeMed(db, id));
  },

  addMeds: (meds) => {
    set((s) => ({ meds: [...s.meds, ...meds] }));
    for (const med of meds) {
      write('medicine', (db) => repo.upsertMed(db, med));
      if (med.photoUri) refreshFingerprint(med.id, med.photoUri);
    }
  },

  logDose: (day, slot, medIds, status) => {
    const at = new Date().toISOString();
    set((s) => {
      const slotLogs = { ...(s.logs[day]?.[slot] ?? {}) };
      for (const id of medIds) slotLogs[id] = { status, at };
      return { logs: { ...s.logs, [day]: { ...(s.logs[day] ?? {}), [slot]: slotLogs } } };
    });
    write('dose', (db) => repo.logDoses(db, day, slot, medIds, status, at));
  },

  unlock: (minutes = 5) => set({ unlockedUntil: Date.now() + minutes * 60_000 }),
  lock: () => set({ unlockedUntil: 0 }),

  resetAll: () => {
    const fresh = defaultSettings();
    set({ settings: fresh, meds: [], logs: {}, unlockedUntil: 0 });
    write('reset', async (db) => {
      await repo.resetAll(db);
      await repo.saveSettings(db, fresh);
    });
  },
}));

export const isUnlocked = () => useStore.getState().unlockedUntil > Date.now();
/** True when the previous start crashed: optional start-up work is skipped for this session. */
export const inSafeMode = () => !!useStore.getState().boot?.previousCrashed;
