// The 'expo' package: only requireOptionalNativeModule, used to find the Android SMS module.
// globalThis.__SMS_OUTBOX collects the messages the fake module "sends".
module.exports = {
  requireOptionalNativeModule(name) {
    if (name !== 'DwayaSms' || !globalThis.__SMS_ENABLED) return null;
    return {
      async sendAsync(phone, message) {
        if (globalThis.__SMS_FAIL) throw new Error('No signal');
        (globalThis.__SMS_OUTBOX ??= []).push({ phone, message });
        return true;
      },
    };
  },
};
