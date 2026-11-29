import { Cairo_400Regular, Cairo_600SemiBold, Cairo_700Bold, Cairo_800ExtraBold, useFonts } from '@expo-google-fonts/cairo';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Alert, AppState, I18nManager, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppProviders } from './src/components/Providers';
import { isRtlLang } from './src/i18n';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { translate } from './src/i18n/translate';
import { syncFamilyTask } from './src/lib/backgroundTasks';
import { clearLastError } from './src/lib/crashGuard';
import { dateKey, slotsForDay } from './src/lib/dates';
import { checkFamilyAlerts } from './src/lib/familyAlert';
import {
  ACTION_SNOOZE,
  ACTION_TAKEN,
  cancelAllReminders,
  clearLastResponse,
  NOTIFICATIONS_AVAILABLE,
  onReminderReceived,
  rescheduleAll,
  scheduleSnooze,
  setForeground,
  setupNotifications,
  useLastNotificationResponse,
  type ReminderData,
} from './src/lib/notifications';
import { flushPendingNavigation, navigateWhenReady, navigationRef, type RootStackParamList } from './src/navigation';
import BoxCheckScreen from './src/screens/BoxCheckScreen';
import EditMedScreen from './src/screens/EditMedScreen';
import EmergencyScreen from './src/screens/EmergencyScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import HomeScreen from './src/screens/HomeScreen';
import MedDetailScreen from './src/screens/MedDetailScreen';
import MedsScreen from './src/screens/MedsScreen';
import ReminderScreen from './src/screens/ReminderScreen';
import ScanScreen from './src/screens/ScanScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import SetupScreen from './src/screens/SetupScreen';
import { useStore } from './src/store/useStore';
import { colors } from './src/theme';

// The app handles right-to-left itself, per selected language (see src/i18n).
try {
  I18nManager.allowRTL(false);
  I18nManager.forceRTL(false);
} catch {}

const Stack = createNativeStackNavigator<RootStackParamList>();


const navTheme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: colors.bg, primary: colors.primary } };

/** Re-schedule all reminders whenever medicines, history or language change (debounced). */
function useReminderSync(ready: boolean) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    const run = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const s = useStore.getState();
        if (!s.settings.setupDone) {
          cancelAllReminders();
          return;
        }
        rescheduleAll(s.meds, s.logs, s.settings.lang).catch((e) => console.warn('reschedule', e));
      }, 600);
    };
    run();
    const unsub = useStore.subscribe((s, prev) => {
      if (s.meds !== prev.meds || s.logs !== prev.logs || s.settings.lang !== prev.settings.lang || s.settings.setupDone !== prev.settings.setupDone) run();
    });
    // iPhone keeps only 64 pending notifications, so refill the list whenever the app is opened.
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active') run();
    });
    return () => {
      unsub();
      appSub.remove();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [ready]);
}

/** Notification taps and action buttons ("I took it", "In 10 min"). */
function useNotificationRouting(ready: boolean) {
  const lastResponse = useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!ready || Platform.OS === 'web' || !lastResponse) return;
    const id = lastResponse.notification.request.identifier + lastResponse.actionIdentifier;
    if (handled.current === id) return;
    handled.current = id;
    clearLastResponse();

    const data = (lastResponse.notification.request.content.data ?? {}) as ReminderData;
    const s = useStore.getState();
    if (!s.settings.setupDone) return;
    const day = data.day ?? dateKey();
    const slot = data.slot;

    if (data.kind === 'dose' && slot && lastResponse.actionIdentifier === ACTION_TAKEN) {
      const ids = s.meds.filter((m) => m.times.includes(slot)).map((m) => m.id);
      s.logDose(day, slot, ids, 'taken');
      navigateWhenReady('Home', undefined);
      return;
    }
    if (data.kind === 'dose' && slot && lastResponse.actionIdentifier === ACTION_SNOOZE) {
      scheduleSnooze(s.meds.filter((m) => m.times.includes(slot)), slot, day, s.settings.lang).catch(() => {});
      navigateWhenReady('Home', undefined);
      return;
    }
    navigateWhenReady('Reminder', { slot, day, test: data.kind === 'test' });
  }, [lastResponse, ready]);

  // App already open when the reminder fires: show the ringing screen right away.
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    const sub = onReminderReceived((data) => {
      if (AppState.currentState !== 'active') return;
      if (!useStore.getState().settings.setupDone) return;
      if (data.kind === 'dose' || data.kind === 'test') {
        navigateWhenReady('Reminder', { slot: data.slot, day: data.day ?? dateKey(), test: data.kind === 'test' });
      }
    });
    return () => sub.remove();
  }, [ready]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setForeground(st === 'active'));
    return () => sub.remove();
  }, []);
}

/** Family safety net: check for unconfirmed doses every 30 s while the app is open, and keep the background task registered. */
function useFamilySafetyNet(ready: boolean) {
  // In safe mode (the previous start crashed) the family check waits until the next normal start.
  const enabled = useStore((s) => s.settings.familyAlerts && s.settings.setupDone && !s.boot?.previousCrashed);
  useEffect(() => {
    if (ready) syncFamilyTask(enabled);
  }, [ready, enabled]);
  useEffect(() => {
    if (!ready || !enabled || Platform.OS === 'web') return;
    const run = () => {
      if (AppState.currentState === 'active') checkFamilyAlerts({ foreground: true }).catch((e) => console.warn('family check', e));
    };
    run();
    const id = setInterval(run, 30_000);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') run();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [ready, enabled]);
}

/**
 * Fallback when notifications are unavailable (some Expo Go builds): while the app is open,
 * open the ringing screen as soon as a dose becomes due.
 */
function useInAppReminders(ready: boolean) {
  const shown = useRef(new Set<string>());
  useEffect(() => {
    if (!ready || NOTIFICATIONS_AVAILABLE || Platform.OS === 'web') return;
    const check = () => {
      const s = useStore.getState();
      if (!s.settings.setupDone || AppState.currentState !== 'active') return;
      const now = new Date();
      const day = dateKey(now);
      for (const slot of slotsForDay(s.meds, s.logs, day, now)) {
        const [h, m] = slot.time.split(':').map(Number);
        const minutesLate = now.getHours() * 60 + now.getMinutes() - (h * 60 + m);
        const key = `${day} ${slot.time}`;
        if (slot.state === 'due' && minutesLate <= 2 && !shown.current.has(key)) {
          shown.current.add(key);
          navigateWhenReady('Reminder', { slot: slot.time, day });
          return;
        }
      }
    };
    check();
    const id = setInterval(check, 15_000);
    return () => clearInterval(id);
  }, [ready]);
}

export default function App() {
  const [fontsLoaded] = useFonts({ Cairo_400Regular, Cairo_600SemiBold, Cairo_700Bold, Cairo_800ExtraBold });
  const hydrated = useStore((s) => s.hydrated);
  const setupDone = useStore((s) => s.settings.setupDone);
  const lang = useStore((s) => s.settings.lang);

  // Open the SQLite database (and import data from older versions) before showing anything.
  useEffect(() => {
    useStore.getState().init();
  }, []);

  useEffect(() => {
    if (hydrated) setupNotifications(lang).catch(() => {});
  }, [hydrated, lang]);

  const ready = fontsLoaded && hydrated;

  // If the previous start crashed, say so once, with the recorded error if there is one.
  useEffect(() => {
    if (!ready) return;
    const boot = useStore.getState().boot;
    if (!boot || (!boot.previousCrashed && !boot.lastError)) return;
    const l = useStore.getState().settings.lang;
    Alert.alert(translate(l, 'crashTitle'), boot.lastError ? boot.lastError.slice(0, 600) : translate(l, 'crashNoDetails'));
    clearLastError();
  }, [ready]);

  useReminderSync(ready);
  useNotificationRouting(ready);
  useInAppReminders(ready);
  useFamilySafetyNet(ready);

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const rtl = isRtlLang(lang);

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
      <AppProviders>
        <NavigationContainer ref={navigationRef} theme={navTheme} onReady={flushPendingNavigation}>
          <StatusBar style="dark" />
          <Stack.Navigator
            initialRouteName={setupDone ? 'Home' : 'Setup'}
            screenOptions={{
              headerShown: false,
              animation: rtl ? 'slide_from_left' : 'slide_from_right',
              contentStyle: { backgroundColor: colors.bg },
            }}
          >
            {!setupDone ? (
              <Stack.Screen name="Setup" component={SetupScreen} />
            ) : (
              <>
                <Stack.Screen name="Home" component={HomeScreen} />
                <Stack.Screen name="Emergency" component={EmergencyScreen} options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="Meds" component={MedsScreen} />
                <Stack.Screen name="MedDetail" component={MedDetailScreen} />
                <Stack.Screen name="EditMed" component={EditMedScreen} />
                <Stack.Screen name="Scan" component={ScanScreen} />
                <Stack.Screen name="Reminder" component={ReminderScreen} options={{ animation: 'fade', gestureEnabled: false }} />
                <Stack.Screen name="Settings" component={SettingsScreen} />
                <Stack.Screen name="History" component={HistoryScreen} />
                <Stack.Screen name="BoxCheck" component={BoxCheckScreen} />
              </>
            )}
          </Stack.Navigator>
        </NavigationContainer>
      </AppProviders>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
