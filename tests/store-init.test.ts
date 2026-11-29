// The upgrade path of a phone that had the previous version: old JSON data -> SQLite at start-up.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { getDb } from '../src/db/connection';
import * as repo from '../src/db/repo';
import { LEGACY_KEY, useStore } from '../src/store/useStore';
import { equal, ok, runAll, test } from './harness';

test('first start after the update: old data imported, app ready, old key removed', async () => {
  const old = {
    state: {
      settings: { setupDone: true, patientName: 'Fatima', lang: 'dj', pharmacyPhone: '0600000000', allergies: ['penicillin'] },
      meds: [
        { id: 'a', name: 'Doliprane 1000 mg', spokenName: 'دوليبران', doseAmount: 1, unit: 'pill', food: 'after', times: ['08:00', '20:00'], startDate: '2026-11-20', durationDays: null, color: '#fff', photoUri: 'file:///data/dwaya/box-1.jpg', createdAt: '2026-11-20T08:00:00.000Z' },
        { id: 'b', name: 'Amlor 5 mg', spokenName: 'أملور', doseAmount: 1, unit: 'capsule', food: 'any', times: ['08:00'], startDate: '2026-11-20', durationDays: null, color: '#fff', createdAt: '2026-11-20T08:00:00.000Z' },
      ],
      logs: { '2026-11-25': { '08:00': { a: { status: 'taken', at: 'x' }, b: { status: 'taken', at: 'x' } } } },
    },
    version: 0,
  };
  await AsyncStorage.setItem(LEGACY_KEY, JSON.stringify(old));
  await useStore.getState().init();
  const s = useStore.getState();
  ok(s.hydrated, 'ready');
  equal(s.dbError, null, 'no database error');
  equal([s.settings.patientName, s.settings.setupDone], ['Fatima', true], 'settings');
  equal(s.meds.map((m) => m.id), ['a', 'b'], 'both medicines');
  equal(s.logs['2026-11-25']?.['08:00']?.a?.status, 'taken', 'history');
  equal(await AsyncStorage.getItem(LEGACY_KEY), null, 'old key removed');
  equal((await repo.medsNeedingFingerprint(await getDb())).map((m) => m.id), ['a'], 'photo waiting for its fingerprint (computed later, one at a time)');
});

test('changes after start-up are written to SQLite', async () => {
  useStore.getState().logDose('2026-11-26', '08:00', ['a'], 'taken');
  await new Promise((r) => setTimeout(r, 50));
  const logs = await repo.loadLogs(await getDb(), '2026-11-01');
  equal(logs['2026-11-26']?.['08:00']?.a?.status, 'taken', 'saved');
});

export default runAll;
