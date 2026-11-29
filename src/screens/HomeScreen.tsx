import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmergencyBar } from '../components/EmergencyBar';
import { PillAvatar } from '../components/PillAvatar';
import { usePinGuard, useToast } from '../components/Providers';
import { HeaderIcon } from '../components/Screen';
import { Banner, Btn, Card, Icon, type IconName, Row, T, tap } from '../components/ui';
import { useI18n } from '../i18n';
import { dateKey, nextSlot, slotsForDay, type SlotState } from '../lib/dates';
import { NOTIFICATIONS_AVAILABLE, notificationsGranted, requestNotificationPermission } from '../lib/notifications';
import { doseLine, reminderSentence } from '../lib/reminderText';
import { speak, stopSpeaking } from '../lib/speech';
import type { ScreenProps } from '../navigation';
import { useStore } from '../store/useStore';
import { colors, radius, shadow, space } from '../theme';

const STATE_STYLE: Record<SlotState, { bg: string; fg: string; icon: IconName; key: 'statusTaken' | 'statusDue' | 'statusMissed' | 'statusUpcoming' }> = {
  done: { bg: colors.successSoft, fg: colors.success, icon: 'check-circle', key: 'statusTaken' },
  due: { bg: colors.accentSoft, fg: '#B4560F', icon: 'bell-ring', key: 'statusDue' },
  missed: { bg: colors.dangerSoft, fg: colors.danger, icon: 'alert-circle', key: 'statusMissed' },
  upcoming: { bg: colors.primarySoft, fg: colors.primary, icon: 'clock-outline', key: 'statusUpcoming' },
};

export default function HomeScreen({ navigation }: ScreenProps<'Home'>) {
  const { t, lang, dir, rtl, formatDate } = useI18n();
  const meds = useStore((s) => s.meds);
  const logs = useStore((s) => s.logs);
  const settings = useStore((s) => s.settings);
  const guard = usePinGuard();
  const toast = useToast();
  const logDose = useStore((s) => s.logDose);
  const [, setTick] = useState(0);
  const [notifOk, setNotifOk] = useState(true);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setTick((x) => x + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  useFocusEffect(
    useCallback(() => {
      notificationsGranted().then(setNotifOk);
      return () => stopSpeaking();
    }, []),
  );

  const now = new Date();
  const today = dateKey(now);
  const todaySlots = slotsForDay(meds, logs, today, now);
  const next = nextSlot(meds, logs, now);
  const hour = now.getHours();
  const greeting = hour < 12 ? t('goodMorning') : hour < 18 ? t('goodAfternoon') : t('goodEvening');
  const expired = settings.subscriptionUntil < today;
  const allDone = todaySlots.length > 0 && todaySlots.every((s) => s.state === 'done');

  const listen = async () => {
    if (!next) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    await speak(reminderSentence(next.slot.meds, lang, settings.patientName), lang, settings.speechRate);
    setSpeaking(false);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: space.xl }} showsVerticalScrollIndicator={false}>
        {/* Top bar */}
        <Row style={{ justifyContent: 'space-between' }}>
          <Row gap={space.sm}>
            <Image source={require('../../assets/icon.png')} style={{ width: 44, height: 44, borderRadius: 14 }} />
            <View>
              <T size={22} weight="extrabold" color={colors.primaryDark}>
                {t('appName')}
              </T>
              <T size={12} color={colors.muted} style={{ marginTop: -8 }}>
                {t('tagline')}
              </T>
            </View>
          </Row>
          <HeaderIcon icon="cog" label={t('settings')} onPress={() => guard(() => navigation.navigate('Settings'))} />
        </Row>

        {/* Greeting */}
        <View>
          <T size={28} weight="extrabold">
            {settings.patientName ? `${greeting}${rtl ? '، ' : ', '}${settings.patientName}` : greeting}
          </T>
          <T size={16} color={colors.muted} style={{ marginTop: -4 }}>
            {formatDate(now)}
          </T>
        </View>

        {!notifOk && Platform.OS !== 'web' ? (
          <Banner icon="bell-off" tone="danger" text={t('remindersOff')} action={t('turnOn')} onAction={async () => setNotifOk(await requestNotificationPermission(lang))} />
        ) : null}
        {!NOTIFICATIONS_AVAILABLE && Platform.OS !== 'web' ? <Banner icon="information-outline" tone="warning" text={t('remindersLimited')} /> : null}
        {expired ? <Banner icon="calendar-alert" tone="warning" text={t('subscriptionExpired')} /> : null}

        {/* Hero: next dose */}
        {meds.length === 0 ? (
          <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
            <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="pill" size={44} color={colors.primary} />
            </View>
            <T size={20} weight="extrabold" align="center">
              {t('noMedsTitle')}
            </T>
            <T size={16} color={colors.muted} align="center">
              {t('noMedsBody')}
            </T>
            <Btn label={t('addMed')} icon="plus" onPress={() => guard(() => navigation.navigate('EditMed', {}))} />
          </Card>
        ) : next ? (
          <LinearGradient colors={next.slot.state === 'due' ? ['#F08A3E', '#D9622B'] : ['#14857A', '#0D5C56']} style={[{ borderRadius: radius.xl, padding: space.lg, gap: space.md }, shadow.raised]}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View>
                <T size={16} weight="bold" color="rgba(255,255,255,0.9)">
                  {next.slot.state === 'due' ? t('dueNow') : t('nextDose')}
                </T>
                <Row gap={space.sm}>
                  <T size={44} weight="extrabold" color={colors.white} style={{ lineHeight: 58 }}>
                    {next.slot.time}
                  </T>
                  {next.day !== today ? (
                    <View style={{ backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: radius.pill, paddingHorizontal: 12 }}>
                      <T size={15} weight="bold" color={colors.white}>
                        {t('tomorrow')}
                      </T>
                    </View>
                  ) : null}
                </Row>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('listen')}
                onPress={() => {
                  tap();
                  listen();
                }}
                style={({ pressed }) => ({
                  width: 72,
                  height: 72,
                  borderRadius: 36,
                  backgroundColor: colors.white,
                  alignItems: 'center',
                  justifyContent: 'center',
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                })}
              >
                <Icon name={speaking ? 'stop' : 'volume-high'} size={36} color={next.slot.state === 'due' ? '#D9622B' : colors.primary} />
              </Pressable>
            </Row>
            <View style={{ gap: space.sm }}>
              {next.slot.meds.slice(0, 4).map((m) => (
                <Pressable key={m.id} onPress={() => navigation.navigate('MedDetail', { id: m.id })}>
                  <View style={{ flexDirection: dir.row, alignItems: 'center', gap: space.md, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: radius.md, padding: space.sm }}>
                    <PillAvatar med={m} size={52} />
                    <View style={{ flex: 1 }}>
                      <T size={18} weight="bold" color={colors.white} numberOfLines={1}>
                        {m.name}
                      </T>
                      <T size={15} color="rgba(255,255,255,0.92)" numberOfLines={1} style={{ marginTop: -4 }}>
                        {doseLine(m, lang)}
                      </T>
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>
            {next.slot.state === 'due' ? (
              <Btn
                label={t('tookIt')}
                icon="check-bold"
                variant="white"
                size="lg"
                onPress={() => {
                  logDose(next.day, next.slot.time, next.slot.pending.map((m) => m.id), 'taken');
                  toast(t('wellDone'));
                }}
              />
            ) : null}
          </LinearGradient>
        ) : allDone ? (
          <Card tone="success" style={{ alignItems: 'center', gap: space.sm }}>
            <Icon name="party-popper" size={44} color={colors.success} />
            <T size={19} weight="extrabold" align="center" color="#14532D">
              {t('allDoneToday')}
            </T>
          </Card>
        ) : null}

        {/* Today's plan */}
        {todaySlots.length > 0 ? (
          <Card style={{ gap: space.sm }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T size={18} weight="extrabold">
                {t('todayPlan')}
              </T>
              {allDone ? <Icon name="check-decagram" size={24} color={colors.success} /> : null}
            </Row>
            {todaySlots.map((s) => {
              const st = STATE_STYLE[s.state];
              const actionable = s.state === 'due' || s.state === 'missed';
              return (
                <Pressable
                  key={s.time}
                  disabled={!actionable}
                  onPress={() => navigation.navigate('Reminder', { slot: s.time, day: today })}
                  style={({ pressed }) => ({
                    flexDirection: dir.row,
                    alignItems: 'center',
                    gap: space.md,
                    paddingVertical: space.sm,
                    paddingHorizontal: space.sm,
                    borderRadius: radius.md,
                    backgroundColor: pressed ? colors.primarySoft : 'transparent',
                  })}
                >
                  <T size={20} weight="extrabold" color={s.state === 'done' ? colors.faint : colors.text} style={{ width: 70 }}>
                    {s.time}
                  </T>
                  <View style={{ flex: 1 }}>
                    <T size={15} numberOfLines={2} color={s.state === 'done' ? colors.muted : colors.text}>
                      {s.meds.map((m) => m.name.split(' ')[0]).join(' · ')}
                    </T>
                  </View>
                  <View style={{ flexDirection: dir.row, alignItems: 'center', gap: 4, backgroundColor: st.bg, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 2 }}>
                    <Icon name={st.icon} size={16} color={st.fg} />
                    <T size={13} weight="bold" color={st.fg}>
                      {t(st.key)}
                    </T>
                  </View>
                </Pressable>
              );
            })}
          </Card>
        ) : null}

        {/* Feature tiles */}
        <Row gap={space.md} align="stretch">
          <Tile icon="pill-multiple" title={t('myMeds')} sub={t('myMedsSub')} color={colors.primary} onPress={() => navigation.navigate('Meds')} />
          <Tile icon="line-scan" title={t('scanTitle')} sub={t('scanSub')} color="#B4560F" bg={colors.accentSoft} onPress={() => navigation.navigate('Scan')} />
        </Row>
        {meds.some((m) => m.photoUri) ? (
          <Row gap={space.md} align="stretch">
            <Tile icon="camera-iris" title={t('boxCheck')} sub={t('boxCheckSub')} color={colors.pharmacy} bg={colors.pharmacySoft} onPress={() => navigation.navigate('BoxCheck')} />
          </Row>
        ) : null}
      </ScrollView>

      <View style={{ paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md }}>
        <EmergencyBar />
      </View>
    </SafeAreaView>
  );
}

function Tile({ icon, title, sub, color, bg = colors.primarySoft, onPress }: { icon: IconName; title: string; sub: string; color: string; bg?: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        { flex: 1, backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, gap: space.sm, transform: [{ scale: pressed ? 0.97 : 1 }] },
        shadow.card,
      ]}
    >
      <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={32} color={color} />
      </View>
      <T size={18} weight="extrabold">
        {title}
      </T>
      <T size={13} color={colors.muted} style={{ marginTop: -6 }}>
        {sub}
      </T>
    </Pressable>
  );
}
