import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY = 'dwaya_ai_key';

/** The AI key is kept in the phone's secure storage, never in the normal app data. */
export async function getAiKey(): Promise<string> {
  try {
    if (Platform.OS === 'web') return (await AsyncStorage.getItem(KEY)) ?? '';
    return (await SecureStore.getItemAsync(KEY)) ?? '';
  } catch {
    return '';
  }
}

export async function setAiKey(value: string): Promise<void> {
  const v = value.trim();
  if (Platform.OS === 'web') {
    if (v) await AsyncStorage.setItem(KEY, v);
    else await AsyncStorage.removeItem(KEY);
    return;
  }
  if (v) await SecureStore.setItemAsync(KEY, v);
  else await SecureStore.deleteItemAsync(KEY);
}

export type AiProvider = 'claude' | 'gemini' | null;

export function detectProvider(key: string): AiProvider {
  const k = key.trim();
  if (k.startsWith('sk-ant-')) return 'claude';
  // Google issues two formats: older "AIza..." keys and newer "AQ." auth keys.
  if (k.startsWith('AIza') || k.startsWith('AQ.')) return 'gemini';
  return null;
}
