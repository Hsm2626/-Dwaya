// Minimal stand-in for react-native so pure logic can run in Node.
// The platform can be chosen per test file with tests/setup/*.ts.
module.exports = {
  I18nManager: { isRTL: false, getConstants: () => ({ isRTL: false }) },
  Platform: { get OS() { return globalThis.__RN_OS || 'android'; } },
  AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
  PermissionsAndroid: {
    PERMISSIONS: { SEND_SMS: 'android.permission.SEND_SMS' },
    RESULTS: { GRANTED: 'granted', DENIED: 'denied' },
    check: async () => !!globalThis.__SMS_PERMISSION,
    request: async () => (globalThis.__SMS_PERMISSION ? 'granted' : 'denied'),
  },
  Linking: { openURL: async (url) => { (globalThis.__OPENED_URLS ??= []).push(url); } },
};
