import { useKeepAwake } from 'expo-keep-awake';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, ScrollView, Vibration, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PillAvatar } from '../components/PillAvatar';
import { Btn, Icon, Row, T } from '../components/ui';
import { demoMeds } from '../data/examples';
import { useI18n } from '../i18n';
import { playOnce, playRing, stopAudio } from '../lib/audio';
import { dateKey, isActiveOn } from '../lib/dates';
import { scheduleSnooze } from '../lib/notifications';
import { doseLine, reminderSentence } from '../lib/reminderText';
import { speak, stopSpeaking } from '../lib/speech';
import type { ScreenProps } from '../navigation';
import { useStore } from '../store/useStore';
import { colors, radius, space } from '../theme';
import type { Medication } from '../types';

type Phase = 'ringing' | 'taken' | 'snoozed' | 'skipped';

/** F3: the "incoming call" reminder. Rings, then reads the exact dose aloud in the chosen language. */
export default function ReminderScreen({ navigation, route }: ScreenProps<'Reminder'>) {
  useKeepAwake();
  const { t, lang } = useI18n();
  const meds = useStore((s) => s.meds);
  const logs = useStore((s) => s.logs);
  const settings = useStore((s) => s.settings);
  const logDose = useStore((s) => s.logDose);

  const test = !!route.params?.test;
  const day = route.params?.day ?? dateKey();
  const now = new Date();
  const slot = route.params?.slot ?? `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  // Freeze the list when the screen opens, so it does not change while the user answers.
  const due: Medication[] = useMemo(() => {
    if (test) {
      const active = meds.filter((m) => isActiveOn(m, dateKey()));
      return (active.length ? active : demoMeds(lang)).slice(0, 3);
    }
    const answered = logs[day]?.[slot] ?? {};
    return meds.filter((m) => isActiveOn(m, day) && m.times.includes(slot) && !answered[m.id]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [phase, setPhase] = useState<Phase>('ringing');
  const alive = useRef(true);
  const sentence = useMemo(() => reminderSentence(due, lang, settings.patientName), [due, lang, settings.patientName]);

  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const sayIt = useCallback(async () => {
    const recorded = due.filter((m) => m.voiceUri);
    const rest = due.filter((m) => !m.voiceUri);
    for (const m of recorded) {
      if (!alive.current) return;
      await playOnce(m.voiceUri!, 60_000);
    }
    if (!alive.current) return;
    if (rest.length || !recorded.length) await speak(reminderSentence(rest.length ? rest : due, lang, settings.patientName), lang, settings.speechRate);
  }, [due, lang, settings.patientName, settings.speechRate]);

  const stopAll = useCallback(() => {
    alive.current = false;
    stopSpeaking();
    stopAudio();
    Vibration.cancel();
  }, []);

  useEffect(() => {
    alive.current = true;
    if (!due.length) return;
    (async () => {
      if (Platform.OS !== 'web') Vibration.vibrate([0, 600, 400, 600, 400, 600]);
      await playRing();
      if (!alive.current) return;
      await sayIt();
      if (!alive.current || !settings.repeatVoice) return;
      await new Promise((r) => setTimeout(r, 1500));
      if (!alive.current) return;
      await sayIt();
    })();
    return stopAll;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = (p: Phase) => {
    stopAll();
    setPhase(p);
    setTimeout(() => navigation.reset({ index: 0, routes: [{ name: 'Home' }] }), p === 'taken' ? 1800 : 2600);
  };

  const onTaken = () => {
    if (!test) logDose(day, slot, due.map((m) => m.id), 'taken');
    finish('taken');
  };
  const onSnooze = () => {
    if (!test) scheduleSnooze(due, slot, day, lang).catch(() => {});
    finish('snoozed');
  };
  const onSkip = () => {
    if (!test) logDose(day, slot, due.map((m) => m.id), 'skipped');
    finish('skipped');
  };
  const replay = () => {
    stopSpeaking();
    stopAudio();
    alive.current = true;
    sayIt();
  };

  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.8] });
  const ringOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] });

  if (phase !== 'ringing' || !due.length) {
    const msg = !due.length ? t('nothingDue') : phase === 'taken' ? t('wellDone') : phase === 'snoozed' ? t('snoozed') : t('skippedMsg');
    const icon = phase === 'taken' ? 'check-bold' : phase === 'snoozed' ? 'alarm-snooze' : 'information-variant';
    return (
      <LinearGradient colors={phase === 'taken' ? ['#16A34A', '#0F766E'] : ['#14857A', '#0D5C56']} style={{ flex: 1 }}>
        <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.xl }}>
          <View style={{ width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={icon} size={80} color={colors.white} />
          </View>
          <T size={26} weight="extrabold" color={colors.white} align="center">
            {msg}
          </T>
          {!due.length ? <Btn label={t('back')} variant="white" onPress={() => navigation.reset({ index: 0, routes: [{ name: 'Home' }] })} /> : null}
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#14857A', '#0D5C56']} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space.xl, gap: space.lg, alignItems: 'stretch' }}>
          {test ? (
            <View style={{ alignSelf: 'center', backgroundColor: colors.accent, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 2 }}>
              <T size={14} weight="bold" color="#3B2410">
                {t('testBadge')}
              </T>
            </View>
          ) : null}
          <View style={{ alignItems: 'center', marginTop: space.md, gap: space.sm }}>
            <View style={{ width: 150, height: 150, alignItems: 'center', justifyContent: 'center' }}>
              <Animated.View
                style={{ position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: colors.white, opacity: ringOpacity, transform: [{ scale: ringScale }] }}
              />
              <View style={{ width: 120, height: 120, borderRadius: 60, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="bell-ring" size={62} color={colors.primary} />
              </View>
            </View>
            <T size={48} weight="extrabold" color={colors.white} align="center" style={{ lineHeight: 64 }}>
              {slot}
            </T>
            <T size={28} weight="extrabold" color={colors.white} align="center">
              {t('itsTime')}
            </T>
          </View>

          <View style={{ gap: space.md }}>
            {due.map((m) => (
              <View key={m.id} style={{ backgroundColor: colors.white, borderRadius: radius.lg, padding: space.md }}>
                <Row>
                  <PillAvatar med={m} size={76} />
                  <View style={{ flex: 1 }}>
                    <T size={20} weight="extrabold" numberOfLines={2}>
                      {m.name}
                    </T>
                    <T size={18} weight="semibold" color={colors.primaryDark}>
                      {doseLine(m, lang)}
                    </T>
                  </View>
                </Row>
              </View>
            ))}
          </View>

          <Row gap={space.md}>
            <View style={{ flex: 1 }}>
              <Btn label={t('replay')} icon="volume-high" variant="white" size="md" onPress={replay} />
            </View>
            <View style={{ flex: 1 }}>
              <Btn
                label={t('boxCheck')}
                icon="camera"
                variant="white"
                size="md"
                onPress={() => {
                  stopAll();
                  navigation.navigate('BoxCheck', { ids: due.map((m) => m.id) });
                }}
              />
            </View>
          </Row>
          <T size={13} color="rgba(255,255,255,0.75)" align="center" numberOfLines={3}>
            {sentence}
          </T>
        </ScrollView>

        <View style={{ paddingHorizontal: space.xl, paddingBottom: space.lg, gap: space.md }}>
          <Btn label={t('tookIt')} icon="check-bold" variant="pharmacy" size="xl" onPress={onTaken} />
          <Row>
            <View style={{ flex: 1 }}>
              <Btn label={t('remindLater')} icon="alarm-snooze" variant="white" size="md" onPress={onSnooze} />
            </View>
          </Row>
          <Btn label={t('skipDose')} variant="ghostLight" size="sm" onPress={onSkip} />
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}
