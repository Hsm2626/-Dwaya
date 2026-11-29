/**
 * F3 engine: offline reminders.
 * Everything is scheduled on the phone itself with the system alarm manager, so reminders
 * ring without internet and without any server or SMS cost.
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import type * as NotificationsModule from 'expo-notifications';
import { Platform } from 'react-native';

import { translate } from '../i18n';
import type { Lang, Logs, Medication } from '../types';
import { addDays, dateKey, daysBetween, endKey, hm, isActiveOn, parseKey, sortTimes } from './dates';
import { notificationBody } from './reminderText';

export const IS_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/**
 * expo-notifications is loaded defensively. Some Expo Go builds on Android lack a native module it
 * needs ("Cannot find native module 'ExpoApplication'"), which would crash the whole app at start.
 * If it fails, the app still runs and reminders ring only while the app is open (see App.tsx).
 * The installable APK always includes it.
 */
function loadNotifications(): typeof NotificationsModule | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications') as typeof NotificationsModule;
  } catch (e) {
    console.warn('expo-notifications unavailable, using in-app reminders only', e);
    return null;
  }
}

const Notifications = loadNotifications();
export const NOTIFICATIONS_AVAILABLE = Notifications != null;

// Android channels cannot change their sound once created, so the id carries the sound.
const CHANNEL_ID = IS_EXPO_GO ? 'dose_reminders_default' : 'dose_reminders_ring';
const CATEGORY_ID = 'dose_reminder';
export const ACTION_TAKEN = 'TAKEN';
export const ACTION_SNOOZE = 'SNOOZE';
export const SNOOZE_MIN = 10;

/** Notification payload we attach to every reminder. */
export interface ReminderData {
  kind: 'dose' | 'test';
  slot?: string;
  day?: string;
  snooze?: boolean;
  [key: string]: unknown;
}

let foreground = true;
export const setForeground = (v: boolean) => {
  foreground = v;
};

if (Notifications) {
  Notifications.setNotificationHandler({
    // While the app is open, the in-app ringing screen takes over, so no banner or sound here.
    handleNotification: async () => ({
      shouldShowBanner: !foreground,
      shouldShowList: true,
      shouldPlaySound: !foreground,
      shouldSetBadge: false,
      priority: Notifications.AndroidNotificationPriority.MAX,
    }),
  });
}

// ---------------------------------------------------------------- helpers used by App.tsx
export type NotificationResponse = NotificationsModule.NotificationResponse;

/** Last tapped notification (or action button), or undefined when notifications are unavailable. */
export const useLastNotificationResponse: () => NotificationResponse | null | undefined = Notifications
  ? Notifications.useLastNotificationResponse
  : () => undefined;

export function clearLastResponse() {
  Notifications?.clearLastNotificationResponseAsync().catch(() => {});
}

export function cancelAllReminders() {
  Notifications?.cancelAllScheduledNotificationsAsync().catch(() => {});
}

/** Called when a reminder fires while the app is open. */
export function onReminderReceived(cb: (data: ReminderData) => void): { remove: () => void } {
  if (!Notifications) return { remove: () => {} };
  const sub = Notifications.addNotificationReceivedListener((n) => cb((n.request.content.data ?? {}) as ReminderData));
  return { remove: () => sub.remove() };
}

export async function setupNotifications(lang: Lang): Promise<void> {
  if (!Notifications) return;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: translate(lang, 'channelName'),
        importance: Notifications.AndroidImportance.MAX,
        ...(IS_EXPO_GO ? {} : { sound: 'ring.wav' }),
        vibrationPattern: [0, 700, 300, 700, 300, 700],
        enableVibrate: true,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        bypassDnd: true,
        audioAttributes: {
          usage: Notifications.AndroidAudioUsage.ALARM,
          contentType: Notifications.AndroidAudioContentType.SONIFICATION,
        },
        lightColor: '#0F766E',
      });
    }
    await Notifications.setNotificationCategoryAsync(CATEGORY_ID, [
      { identifier: ACTION_TAKEN, buttonTitle: translate(lang, 'tookIt'), options: { opensAppToForeground: true } },
      { identifier: ACTION_SNOOZE, buttonTitle: translate(lang, 'notifSnooze'), options: { opensAppToForeground: true } },
    ]);
  } catch (e) {
    console.warn('setupNotifications', e);
  }
}

export async function notificationsGranted(): Promise<boolean> {
  if (!Notifications) return true; // nothing to ask for; the in-app fallback needs no permission
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(lang: Lang): Promise<boolean> {
  if (!Notifications) return true;
  await setupNotifications(lang); // Android 13+ shows the prompt only once a channel exists
  const p = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return p.granted;
}

export async function exactAlarmsGranted(): Promise<boolean> {
  if (!Notifications || Platform.OS !== 'android') return true;
  try {
    return (await Notifications.getExactAlarmPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export async function requestExactAlarms(): Promise<void> {
  if (!Notifications || Platform.OS !== 'android') return;
  try {
    // Opens the "Alarms & reminders" system screen. The promise may never resolve if the user
    // changes nothing, so we do not wait for it.
    Notifications.requestExactAlarmPermissionsAsync().catch(() => {});
  } catch {}
}

function content(meds: Medication[], time: string, lang: Lang, data: ReminderData): NotificationsModule.NotificationContentInput {
  return {
    title: translate(lang, 'notifTitle', { time }),
    body: notificationBody(meds, lang),
    data,
    sound: IS_EXPO_GO ? true : 'ring.wav',
    // only called once Notifications has loaded
    priority: Notifications!.AndroidNotificationPriority.MAX,
    categoryIdentifier: CATEGORY_ID,
    vibrate: [0, 700, 300, 700],
    color: '#0F766E',
  };
}

// Android allows about 500 alarms per app. iOS keeps only 64 pending notifications per app,
// so on iPhone we schedule the soonest ones (leaving room for snooze and test alarms) and
// top the list up every time the app is opened.
const MAX_DATE_TRIGGERS = Platform.OS === 'ios' ? 58 : 400;
const DAILY_IF_LONGER_THAN = 45; // days

/**
 * Cancel everything and schedule reminders again from the current medicine list.
 * - A time slot with a long-term medicine gets one repeating daily alarm.
 * - A slot with only short courses gets one alarm per remaining day, so it stops by itself.
 */
export async function rescheduleAll(meds: Medication[], logs: Logs, lang: Lang): Promise<number> {
  if (!Notifications) return 0;
  if (!(await notificationsGranted())) return 0;
  await setupNotifications(lang);
  // Cancel the regular reminders but keep pending "remind me in 10 min" and test alarms.
  for (const n of await Notifications.getAllScheduledNotificationsAsync()) {
    const d = (n.content.data ?? {}) as ReminderData;
    if (d.snooze || d.kind === 'test') continue;
    await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }

  const delivery: NotificationsModule.NotificationDelivery = (await exactAlarmsGranted()) ? 'alarmClock' : 'bestEffort';
  const now = new Date();
  const today = dateKey(now);
  const relevant = meds.filter((m) => {
    const end = endKey(m);
    return end == null || end >= today;
  });

  let count = 0;
  // One-off alarms are collected first, then the soonest ones are scheduled.
  const oneOffs: { when: Date; meds: Medication[]; time: string; day: string }[] = [];
  for (const time of sortTimes(relevant.flatMap((m) => m.times))) {
    const inSlot = relevant.filter((m) => m.times.includes(time));
    const { hour, minute } = hm(time);
    const lastEnd = inSlot.reduce<string>((acc, m) => {
      const e = endKey(m);
      if (e == null || acc === '9999-12-31') return '9999-12-31';
      return e > acc ? e : acc;
    }, today);
    const horizon = daysBetween(today, lastEnd);

    if (horizon > DAILY_IF_LONGER_THAN) {
      const activeToday = inSlot.filter((m) => isActiveOn(m, today));
      await Notifications.scheduleNotificationAsync({
        content: content(activeToday.length ? activeToday : inSlot, time, lang, { kind: 'dose', slot: time }),
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL_ID, delivery },
      });
      count++;
      continue;
    }

    for (let i = 0; i <= horizon; i++) {
      const day = dateKey(addDays(now, i));
      const dayMeds = inSlot.filter((m) => isActiveOn(m, day));
      if (!dayMeds.length) continue;
      const answered = logs[day]?.[time] ?? {};
      if (dayMeds.every((m) => answered[m.id])) continue; // already taken or skipped
      const when = parseKey(day);
      when.setHours(hour, minute, 0, 0);
      if (when.getTime() <= Date.now() + 5_000) continue;
      oneOffs.push({ when, meds: dayMeds, time, day });
    }
  }

  oneOffs.sort((a, b) => a.when.getTime() - b.when.getTime());
  const room = Math.max(0, MAX_DATE_TRIGGERS - count);
  for (const o of oneOffs.slice(0, room)) {
    await Notifications.scheduleNotificationAsync({
      content: content(o.meds, o.time, lang, { kind: 'dose', slot: o.time, day: o.day }),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: o.when, channelId: CHANNEL_ID, delivery },
    });
    count++;
  }
  return count;
}

export async function scheduleSnooze(meds: Medication[], slot: string, day: string, lang: Lang): Promise<void> {
  if (!Notifications) return;
  const when = new Date(Date.now() + SNOOZE_MIN * 60_000);
  await Notifications.scheduleNotificationAsync({
    content: content(meds, slot, lang, { kind: 'dose', slot, day, snooze: true }),
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: CHANNEL_ID, delivery: (await exactAlarmsGranted()) ? 'alarmClock' : 'bestEffort' },
  });
}

/** Demo helper: rings in 10 seconds with the current medicines. */
export async function scheduleTest(meds: Medication[], lang: Lang): Promise<void> {
  if (!Notifications) return;
  const time = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
  await Notifications.scheduleNotificationAsync({
    content: content(meds.slice(0, 3), time, lang, { kind: 'test' }),
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(Date.now() + 10_000), channelId: CHANNEL_ID, delivery: 'alarmClock' },
  });
}

export async function scheduledCount(): Promise<number> {
  if (!Notifications) return 0;
  return (await Notifications.getAllScheduledNotificationsAsync()).length;
}
