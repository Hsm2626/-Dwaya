// Fake expo-notifications: keeps scheduled notifications in an array the tests can inspect.
const scheduled = [];
let nextId = 0;
module.exports = {
  __scheduled: scheduled,
  SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date' },
  AndroidNotificationPriority: { MAX: 'max' },
  AndroidImportance: { MAX: 5 },
  AndroidNotificationVisibility: { PUBLIC: 1 },
  AndroidAudioUsage: { ALARM: 4 },
  AndroidAudioContentType: { SONIFICATION: 4 },
  getPermissionsAsync: async () => ({ granted: true, status: 'granted' }),
  requestPermissionsAsync: async () => ({ granted: true, status: 'granted' }),
  setNotificationChannelAsync: async () => {},
  setNotificationCategoryAsync: async () => {},
  setNotificationHandler: () => {},
  getAllScheduledNotificationsAsync: async () => scheduled.slice(),
  cancelScheduledNotificationAsync: async (id) => { const i = scheduled.findIndex((n) => n.identifier === id); if (i >= 0) scheduled.splice(i, 1); },
  cancelAllScheduledNotificationsAsync: async () => { scheduled.length = 0; },
  scheduleNotificationAsync: async (req) => { const n = { identifier: String(++nextId), content: req.content, trigger: req.trigger }; scheduled.push(n); return n.identifier; },
  canScheduleExactNotificationsAsync: async () => true,
  requestExactAlarmPermissionsAsync: async () => true,
  useLastNotificationResponse: () => null,
  addNotificationReceivedListener: () => ({ remove() {} }),
};
