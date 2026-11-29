import { requireOptionalNativeModule } from 'expo';
import { Linking, PermissionsAndroid, Platform } from 'react-native';

import { cleanNumber } from './phone';

/**
 * Sending an SMS without the user pressing "Send" needs native Android code: our own small module
 * in modules/dwaya-sms (Kotlin, Android SmsManager). It is present in the APK, not in Expo Go,
 * and iPhones never allow it. Without it, we open the SMS app with the message ready instead.
 */
interface DwayaSmsModule {
  sendAsync(phone: string, message: string): Promise<boolean>;
}

function nativeModule(): DwayaSmsModule | null {
  if (Platform.OS !== 'android') return null;
  try {
    return requireOptionalNativeModule<DwayaSmsModule>('DwayaSms');
  } catch {
    return null;
  }
}

/** True when this build can send an SMS by itself (Android APK with our native module). */
export function canSendDirectly(): boolean {
  return nativeModule() != null;
}

export async function smsPermissionGranted(): Promise<boolean> {
  if (!nativeModule()) return false;
  return PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.SEND_SMS);
}

export async function requestSmsPermission(): Promise<boolean> {
  if (!nativeModule()) return false;
  const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.SEND_SMS);
  return r === PermissionsAndroid.RESULTS.GRANTED;
}

export async function sendSmsDirect(phone: string, message: string): Promise<void> {
  const m = nativeModule();
  if (!m) throw new Error('Direct SMS is not available in this build');
  await m.sendAsync(cleanNumber(phone), message);
}

/** Opens the phone's SMS app with the number and message filled in; the user presses Send. */
export async function openSmsComposer(phone: string, message: string): Promise<void> {
  const sep = Platform.OS === 'ios' ? '&' : '?';
  await Linking.openURL(`sms:${cleanNumber(phone)}${sep}body=${encodeURIComponent(message)}`);
}
