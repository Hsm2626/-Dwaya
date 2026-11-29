import { createNavigationContainerRef } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { MedInfo } from './types';

export type RootStackParamList = {
  Setup: undefined;
  Home: undefined;
  Emergency: { kind: 'pharmacy' | 'ambulance' };
  Meds: undefined;
  MedDetail: { id: string };
  EditMed: { id?: string; info?: MedInfo; photoUri?: string };
  Scan: { forMedId?: string } | undefined;
  Reminder: { slot?: string; day?: string; test?: boolean };
  Settings: undefined;
  History: undefined;
  /** ids: the medicines due at the reminder that opened this screen. */
  BoxCheck: { ids?: string[] } | undefined;
};

export type ScreenProps<T extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, T>;

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

/** Navigate from outside React (notification taps). Queues until the navigator is ready. */
let pending: (() => void) | null = null;

export function navigateWhenReady<T extends keyof RootStackParamList>(name: T, params: RootStackParamList[T]) {
  const go = () => {
    // @ts-expect-error generic navigate signature
    navigationRef.navigate(name, params);
  };
  if (navigationRef.isReady()) go();
  else pending = go;
}

export function flushPendingNavigation() {
  if (pending && navigationRef.isReady()) {
    const p = pending;
    pending = null;
    p();
  }
}
