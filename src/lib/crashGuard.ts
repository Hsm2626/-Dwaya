/**
 * Crash guard: makes a crash at start-up visible and stops it from repeating.
 *
 * 1. Any fatal JavaScript error is written to a file *synchronously* (before Android closes the app),
 *    so the next start can show what happened.
 * 2. A "boot stage" is saved while the app starts. If the previous start never reached "ok", the app
 *    crashed (also for native crashes, which JavaScript cannot catch) and this start runs in safe
 *    mode: optional start-up work (box fingerprints, background task, family check) is skipped.
 * 3. If the crash happened while computing box fingerprints, that step is switched off for good;
 *    fingerprints are then only computed when a photo is taken.
 *
 * index.ts imports this file first, so the handler is in place before any other module runs.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

const BOOT_KEY = 'dwaya-boot-stage';
const NO_BACKFILL_KEY = 'dwaya-no-fingerprint-backfill';
const ERROR_FILE = 'dwaya-last-error.txt';

type Stage = 'starting' | 'backfill' | 'ok';

export interface BootInfo {
  /** The previous start did not finish: this start runs in safe mode. */
  previousCrashed: boolean;
  /** Box fingerprints for old photos are no longer computed at start-up. */
  backfillDisabled: boolean;
  /** The last fatal JavaScript error, if one was recorded. */
  lastError: string | null;
}

function errorFile(): File | null {
  if (Platform.OS === 'web') return null;
  try {
    return new File(Paths.document, ERROR_FILE);
  } catch {
    return null;
  }
}

function saveErrorSync(text: string) {
  try {
    const f = errorFile();
    if (!f) return;
    if (!f.exists) f.create();
    f.writeSync(`${new Date().toISOString()}\n${text}`.slice(0, 4000));
  } catch {}
}

export function readLastError(): string | null {
  try {
    const f = errorFile();
    return f && f.exists ? f.textSync() : null;
  } catch {
    return null;
  }
}

export function clearLastError() {
  try {
    const f = errorFile();
    if (f && f.exists) f.delete();
  } catch {}
}

// Install the fatal-error recorder as soon as this file loads.
type Handler = (error: unknown, isFatal?: boolean) => void;
const eu = (globalThis as unknown as { ErrorUtils?: { getGlobalHandler(): Handler; setGlobalHandler(h: Handler): void } }).ErrorUtils;
if (eu) {
  const previous = eu.getGlobalHandler();
  eu.setGlobalHandler((error, isFatal) => {
    if (isFatal) {
      const e = error instanceof Error ? error : new Error(String(error));
      saveErrorSync(`${e.name}: ${e.message}\n${(e.stack ?? '').split('\n').slice(0, 8).join('\n')}`);
    }
    previous(error, isFatal);
  });
}

async function setStage(stage: Stage) {
  try {
    await AsyncStorage.setItem(BOOT_KEY, stage);
  } catch {}
}

/** Called once at start-up, before any optional work. */
export async function beginBoot(): Promise<BootInfo> {
  let previous: string | null = null;
  let backfillDisabled = false;
  try {
    previous = await AsyncStorage.getItem(BOOT_KEY);
    if (previous === 'backfill') await AsyncStorage.setItem(NO_BACKFILL_KEY, '1');
    backfillDisabled = (await AsyncStorage.getItem(NO_BACKFILL_KEY)) === '1';
  } catch {}
  await setStage('starting');
  return {
    previousCrashed: previous === 'starting' || previous === 'backfill',
    backfillDisabled,
    lastError: readLastError(),
  };
}

/** The risky step starts: if the app dies now, the next start switches it off. */
export const enterBackfill = () => setStage('backfill');

/** Start-up went fine (called a few seconds after the first screen, and after the backfill). */
export const markBootOk = () => setStage('ok');
