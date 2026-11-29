import { Alert, Linking, Platform } from 'react-native';

/** Keep digits and a leading +. */
export const cleanNumber = (n: string) => n.replace(/[^\d+]/g, '');

/** "+212600000000" -> "+212 6 00 00 00 00" */
export function prettyNumber(n: string): string {
  const c = cleanNumber(n);
  const m = c.match(/^\+212(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/);
  if (m) return `+212 ${m[1]} ${m[2]} ${m[3]} ${m[4]} ${m[5]}`;
  const local = c.match(/^0(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/);
  if (local) return `0${local[1]} ${local[2]} ${local[3]} ${local[4]} ${local[5]}`;
  return c;
}

/** Opens the phone dialer with the number ready. Android does not let apps dial emergency numbers silently. */
export async function callNumber(n: string): Promise<void> {
  const url = `tel:${cleanNumber(n)}`;
  try {
    await Linking.openURL(url);
  } catch {
    if (Platform.OS !== 'web') Alert.alert('', cleanNumber(n));
  }
}

export const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
