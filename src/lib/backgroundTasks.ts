import { Platform } from 'react-native';

import { checkFamilyAlerts } from './familyAlert';

/**
 * Android runs this task in the background (WorkManager), at most every 15 minutes and later when
 * the phone is in deep sleep. It must be defined when the JavaScript bundle loads, so index.ts imports
 * this file before the app starts.
 *
 * The two modules are loaded inside try/catch: if they are missing or fail, the app still starts
 * (only the background check is lost; the check while the app is open keeps working).
 */
export const FAMILY_TASK = 'dwaya-family-check';

type TM = typeof import('expo-task-manager');
type BT = typeof import('expo-background-task');
let TaskManager: TM | null = null;
let BackgroundTask: BT | null = null;

if (Platform.OS !== 'web') {
  try {
    TaskManager = require('expo-task-manager') as TM;
    BackgroundTask = require('expo-background-task') as BT;
    const bt = BackgroundTask;
    TaskManager.defineTask(FAMILY_TASK, async () => {
      try {
        await checkFamilyAlerts({ foreground: false });
        return bt.BackgroundTaskResult.Success;
      } catch (e) {
        console.warn('family task', e);
        return bt.BackgroundTaskResult.Failed;
      }
    });
  } catch (e) {
    console.warn('background task unavailable', e);
    TaskManager = null;
    BackgroundTask = null;
  }
}

/** Registers the background check while the safety net is on, removes it when it is off. */
export async function syncFamilyTask(enabled: boolean): Promise<void> {
  if (!TaskManager || !BackgroundTask) return;
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(FAMILY_TASK);
    if (enabled && !registered) await BackgroundTask.registerTaskAsync(FAMILY_TASK, { minimumInterval: 15 });
    if (!enabled && registered) await BackgroundTask.unregisterTaskAsync(FAMILY_TASK);
  } catch (e) {
    console.warn('family task register', e);
  }
}
