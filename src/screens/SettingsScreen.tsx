import { useFocusEffect } from '@react-navigation/native';
import Constants from 'expo-constants';
import React, { useCallback, useState } from 'react';
import { Platform, View } from 'react-native';

import { Field } from '../components/Field';
import { LanguagePicker } from '../components/LanguagePicker';
import { useToast } from '../components/Providers';
import { Header, Screen } from '../components/Screen';
import { TimePickerModal } from '../components/TimePickerModal';
import { Banner, Btn, Card, Chip, ChipWrap, Divider, Icon, Row, SectionTitle, T } from '../components/ui';
import { ALLERGIES } from '../data/allergies';
import { demoMeds } from '../data/examples';
import { getDb } from '../db/connection';
import * as repo from '../db/repo';
import { useI18n } from '../i18n';
import { DEFAULT_MODELS } from '../lib/ai';
import { confirmAsk } from '../lib/confirm';
import { addDays, dateKey, parseKey } from '../lib/dates';
import { sendTestFamilySms } from '../lib/familyAlert';
import {
  NOTIFICATIONS_AVAILABLE,
  exactAlarmsGranted,
  notificationsGranted,
  requestExactAlarms,
  requestNotificationPermission,
  rescheduleAll,
  scheduledCount,
  scheduleTest,
} from '../lib/notifications';
import { cleanNumber } from '../lib/phone';
import { reminderSentence } from '../lib/reminderText';
import { detectProvider, getAiKey, setAiKey } from '../lib/secret';
import { canSendDirectly, requestSmsPermission, smsPermissionGranted } from '../lib/sms';
import { speak, voiceStatus } from '../lib/speech';
import type { ScreenProps } from '../navigation';
import { useStore } from '../store/useStore';
import { colors, space } from '../theme';

const RATES = [
  { key: 'slow', value: 0.7 },
  { key: 'normal', value: 0.85 },
  { key: 'fast', value: 1.0 },
] as const;

export default function SettingsScreen({ navigation }: ScreenProps<'Settings'>) {
  const { t, lang, formatDate } = useI18n();
  const toast = useToast();
  const settings = useStore((s) => s.settings);
  const meds = useStore((s) => s.meds);
  const logs = useStore((s) => s.logs);
  const update = useStore((s) => s.updateSettings);
  const addMeds = useStore((s) => s.addMeds);
  const resetAll = useStore((s) => s.resetAll);

  const [notif, setNotif] = useState(true);
  const [exact, setExact] = useState(true);
  const [count, setCount] = useState(0);
  const [voice, setVoice] = useState<{ available: boolean; offline: boolean | null } | null>(null);
  const [aiKey, setAiKeyState] = useState('');
  const [newPin, setNewPin] = useState('');
  const [hoursPicker, setHoursPicker] = useState<'open' | 'close' | null>(null);

  const dbError = useStore((s) => s.dbError);
  const safeMode = useStore((s) => !!s.boot?.previousCrashed);
  const [smsPerm, setSmsPerm] = useState(false);
  const [lastAlerts, setLastAlerts] = useState<Awaited<ReturnType<typeof repo.lastFamilyAlerts>>>([]);

  const refresh = useCallback(async () => {
    setNotif(await notificationsGranted());
    setExact(await exactAlarmsGranted());
    setCount(await scheduledCount());
    setVoice(await voiceStatus(lang));
    setSmsPerm(await smsPermissionGranted());
    setLastAlerts(await repo.lastFamilyAlerts(await getDb()).catch(() => []));
  }, [lang]);

  const toggleFamily = async () => {
    if (settings.familyAlerts) return update({ familyAlerts: false });
    if (!cleanNumber(settings.familyPhone)) return toast(t('familyNeedsNumber'), 'info');
    if (canSendDirectly()) setSmsPerm(await requestSmsPermission());
    update({ familyAlerts: true });
  };

  const sendFamilyTest = async () => {
    if (!cleanNumber(settings.familyPhone)) return toast(t('familyNeedsNumber'), 'info');
    try {
      const how = await sendTestFamilySms(lang, settings.patientName, settings.familyPhone);
      if (how === 'sms') toast(t('familyTestSent'));
    } catch (e) {
      console.warn('test sms', e);
      toast(t('familyNoPermission'), 'info');
    }
  };

  useFocusEffect(
    useCallback(() => {
      refresh();
      getAiKey().then(setAiKeyState);
    }, [refresh]),
  );

  const provider = detectProvider(aiKey);
  const today = dateKey();
  const expired = settings.subscriptionUntil < today;

  const toggleAllergy = (id: string) =>
    update({ allergies: settings.allergies.includes(id) ? settings.allergies.filter((a) => a !== id) : [...settings.allergies, id] });

  const testReminder = async () => {
    if (Platform.OS === 'web') {
      navigation.navigate('Reminder', { test: true });
      return;
    }
    if (!NOTIFICATIONS_AVAILABLE) {
      toast(t('testInApp'), 'info');
      setTimeout(() => navigation.navigate('Reminder', { test: true }), 10_000);
      return;
    }
    if (!(await notificationsGranted())) {
      setNotif(await requestNotificationPermission(lang));
      return;
    }
    await scheduleTest(meds, lang);
    toast(t('testScheduled'), 'info');
  };

  return (
    <Screen header={<Header title={t('settings')} subtitle={t('pharmacistOnly')} />}>
      {dbError ? <Banner icon="database-alert" tone="danger" text={`${t('dbError')}: ${dbError}`} /> : null}
      {safeMode ? <Banner icon="shield-alert-outline" tone="warning" text={t('crashSafeMode')} /> : null}
      {/* Language */}
      <SectionTitle icon="translate">{t('language')}</SectionTitle>
      <LanguagePicker />

      {/* Patient */}
      <SectionTitle icon="account-heart">{t('patientSection')}</SectionTitle>
      <Card style={{ gap: space.md }}>
        <Field label={t('patientName')} value={settings.patientName} onChangeText={(v) => update({ patientName: v })} hint={t('patientNameHint')} />
        <T size={15} weight="semibold" color={colors.muted}>
          {t('allergies')}
        </T>
        <ChipWrap>
          {ALLERGIES.map((a) => (
            <Chip key={a.id} label={a.label[lang]} selected={settings.allergies.includes(a.id)} onPress={() => toggleAllergy(a.id)} />
          ))}
        </ChipWrap>
        <Field label={t('otherAllergies')} value={settings.otherAllergies} onChangeText={(v) => update({ otherAllergies: v })} />
      </Card>

      {/* Pharmacy */}
      <SectionTitle icon="storefront-outline">{t('pharmacySection')}</SectionTitle>
      <Card style={{ gap: space.md }}>
        <Field label={t('pharmacyName')} value={settings.pharmacyName} onChangeText={(v) => update({ pharmacyName: v })} />
        <Field label={t('pharmacyPhone')} value={settings.pharmacyPhone} onChangeText={(v) => update({ pharmacyPhone: v })} keyboardType="phone-pad" forceLtr />
        <T size={15} weight="semibold" color={colors.muted}>
          {t('openingHours')}
        </T>
        <Row gap={space.sm}>
          <Chip label={`${t('opens')} ${settings.pharmacyOpen}`} icon="store-clock-outline" onPress={() => setHoursPicker('open')} />
          <Chip label={`${t('closes')} ${settings.pharmacyClose}`} icon="store-off-outline" onPress={() => setHoursPicker('close')} />
        </Row>
        <Divider />
        <Field
          label={t('ambulanceNumber')}
          value={settings.ambulanceNumber}
          onChangeText={(v) => update({ ambulanceNumber: v })}
          keyboardType="phone-pad"
          hint={t('ambulanceHint')}
          forceLtr
        />
      </Card>

      {/* Family safety net */}
      <SectionTitle icon="account-heart-outline">{t('familyTitle')}</SectionTitle>
      <Card style={{ gap: space.md }}>
        <T size={15} color={colors.muted}>
          {t('familyHint')}
        </T>
        <Field label={t('familyName')} value={settings.familyName} onChangeText={(v) => update({ familyName: v })} />
        <Field label={t('familyPhone')} value={settings.familyPhone} onChangeText={(v) => update({ familyPhone: v })} keyboardType="phone-pad" forceLtr />
        <Chip
          label={t('familyEnable')}
          icon={settings.familyAlerts ? 'checkbox-marked' : 'checkbox-blank-outline'}
          selected={settings.familyAlerts}
          onPress={toggleFamily}
        />
        {settings.familyAlerts ? (
          <>
            <T size={15} weight="semibold" color={colors.muted}>
              {t('familyAfter')}
            </T>
            <ChipWrap>
              {[30, 60, 120].map((n) => (
                <Chip key={n} label={t('familyMinutes', { n })} selected={settings.familyAfterMin === n} onPress={() => update({ familyAfterMin: n })} />
              ))}
              <Chip label={t('familyTestChip')} selected={settings.familyAfterMin === 1} onPress={() => update({ familyAfterMin: 1 })} />
            </ChipWrap>
            {Platform.OS !== 'web' && !canSendDirectly() ? (
              <Banner icon="information-outline" tone="info" text={t('familyComposer')} />
            ) : Platform.OS !== 'web' && !smsPerm ? (
              <Banner icon="message-alert-outline" tone="danger" text={t('familyNoPermission')} action={t('turnOn')} onAction={async () => setSmsPerm(await requestSmsPermission())} />
            ) : null}
          </>
        ) : null}
        <Btn label={t('familyTest')} icon="message-text-outline" variant="soft" onPress={sendFamilyTest} />
        {lastAlerts.length ? (
          <View style={{ gap: 2 }}>
            <T size={14} weight="bold" color={colors.muted}>
              {t('familyLastAlerts')}
            </T>
            {lastAlerts.map((a) => (
              <T key={`${a.dose_date}${a.dose_time}`} size={13} color={colors.muted} numberOfLines={1}>
                {`${a.dose_date} ${a.dose_time} · ${a.medicines}`}
              </T>
            ))}
          </View>
        ) : null}
      </Card>

      {/* Voice */}
      <SectionTitle icon="account-voice">{t('voiceSection')}</SectionTitle>
      <Card style={{ gap: space.md }}>
        {voice && Platform.OS !== 'web' ? (
          voice.available ? (
            <Banner icon="check-circle" tone="success" text={`${t('voiceOk')}${voice.offline ? `  ${t('voiceOffline')}` : ''}`} />
          ) : (
            <Banner icon="alert" tone="warning" text={t('voiceMissing')} />
          )
        ) : null}
        <T size={15} weight="semibold" color={colors.muted}>
          {t('speechRate')}
        </T>
        <ChipWrap>
          {RATES.map((r) => (
            <Chip key={r.key} label={t(r.key)} selected={Math.abs(settings.speechRate - r.value) < 0.01} onPress={() => update({ speechRate: r.value })} />
          ))}
        </ChipWrap>
        <Chip label={t('repeatVoice')} icon={settings.repeatVoice ? 'checkbox-marked' : 'checkbox-blank-outline'} selected={settings.repeatVoice} onPress={() => update({ repeatVoice: !settings.repeatVoice })} />
        <Btn
          label={t('testVoice')}
          icon="volume-high"
          variant="soft"
          onPress={() => speak(reminderSentence(meds.length ? meds.slice(0, 1) : demoMeds(lang).slice(0, 1), lang, settings.patientName), lang, settings.speechRate)}
        />
      </Card>

      {/* Reminders */}
      <SectionTitle icon="bell-ring-outline">{t('remindersSection')}</SectionTitle>
      <Card style={{ gap: space.md }}>
        {Platform.OS !== 'web' && !NOTIFICATIONS_AVAILABLE ? <Banner icon="information-outline" tone="warning" text={t('remindersLimited')} /> : null}
        {Platform.OS !== 'web' && NOTIFICATIONS_AVAILABLE ? (
          <>
            {notif ? (
              <Banner icon="bell-check" tone="success" text={`${t('notifOn')}  ·  ${t('scheduledCount', { n: count })}`} />
            ) : (
              <Banner icon="bell-off" tone="danger" text={t('notifOff')} action={t('allow')} onAction={async () => setNotif(await requestNotificationPermission(lang))} />
            )}
            {Platform.OS === 'android' ? (
              exact ? (
                <Banner icon="alarm-check" tone="success" text={t('exactOn')} />
              ) : (
                <Banner
                  icon="alarm"
                  tone="warning"
                  text={t('exactOff')}
                  action={t('allow')}
                  onAction={() => {
                    requestExactAlarms();
                    setTimeout(refresh, 4000);
                  }}
                />
              )
            ) : null}
          </>
        ) : null}
        <Btn label={t('testReminder')} icon="bell-ring" onPress={testReminder} />
        {Platform.OS !== 'web' && NOTIFICATIONS_AVAILABLE ? (
          <Btn
            label={t('scheduledCount', { n: count })}
            icon="calendar-sync"
            variant="ghost"
            size="sm"
            onPress={async () => {
              const n = await rescheduleAll(meds, logs, lang);
              setCount(n);
              toast(t('scheduledCount', { n }));
            }}
          />
        ) : null}
      </Card>

      {/* AI */}
      <SectionTitle icon="creation">{t('aiSection')}</SectionTitle>
      <Card style={{ gap: space.md }}>
        <Field label={t('aiKey')} value={aiKey} onChangeText={setAiKeyState} placeholder="sk-ant-... / AIza... / AQ...." hint={t('aiKeyHint')} secure forceLtr />
        {aiKey ? (
          provider ? (
            <Banner icon="check-circle" tone="success" text={t('aiDetected', { p: provider === 'claude' ? 'Claude (Anthropic)' : 'Gemini (Google)' })} />
          ) : (
            <Banner icon="alert" tone="warning" text={t('aiInvalid')} />
          )
        ) : null}
        <Field
          label={`${t('aiModel')} (${t('optional')})`}
          value={settings.aiModel}
          onChangeText={(v) => update({ aiModel: v })}
          placeholder={provider === 'gemini' ? DEFAULT_MODELS.gemini : DEFAULT_MODELS.claude}
          hint={t('aiModelHint')}
          forceLtr
        />
        <Btn
          label={t('save')}
          icon="content-save"
          variant="soft"
          onPress={async () => {
            await setAiKey(aiKey);
            toast(t('saved'));
          }}
        />
      </Card>

      {/* Subscription */}
      <SectionTitle icon="card-account-details-outline">{t('subscriptionSection')}</SectionTitle>
      <Card style={{ gap: space.md }}>
        <Row>
          <Icon name={expired ? 'calendar-remove' : 'calendar-check'} size={30} color={expired ? colors.danger : colors.success} />
          <View style={{ flex: 1 }}>
            <T size={16} weight="bold">
              {t('plan')}
            </T>
            <T size={15} color={expired ? colors.danger : colors.muted} style={{ marginTop: -4 }}>
              {expired ? t('expired') : t('validUntil', { date: formatDate(settings.subscriptionUntil, false) })}
            </T>
          </View>
        </Row>
        <Btn
          label={t('renew')}
          icon="autorenew"
          variant="soft"
          onPress={() => {
            const base = settings.subscriptionUntil > today ? parseKey(settings.subscriptionUntil) : new Date();
            update({ subscriptionUntil: dateKey(addDays(base, 30)) });
            toast(t('saved'));
          }}
        />
      </Card>

      {/* PIN */}
      <SectionTitle icon="shield-lock-outline">{t('securitySection')}</SectionTitle>
      <Card style={{ gap: space.md }}>
        <Field label={t('newPin')} value={newPin} onChangeText={(v) => setNewPin(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" secure forceLtr maxLength={4} />
        <Btn
          label={t('changePin')}
          icon="lock-reset"
          variant="soft"
          disabled={newPin.length !== 4}
          onPress={() => {
            update({ pin: newPin });
            setNewPin('');
            toast(t('pinChanged'));
          }}
        />
      </Card>

      {/* Demo and history */}
      <SectionTitle icon="presentation">{t('demoSection')}</SectionTitle>
      <Card style={{ gap: space.md }}>
        <Btn
          label={t('loadDemo')}
          icon="pill-multiple"
          variant="soft"
          onPress={() => {
            addMeds(demoMeds(lang));
            toast(t('demoLoaded'));
          }}
        />
        <Btn label={t('history')} icon="chart-box-outline" variant="outline" onPress={() => navigation.navigate('History')} />
      </Card>

      {/* About and reset */}
      <SectionTitle icon="information-outline">{t('about')}</SectionTitle>
      <Card style={{ gap: space.sm }}>
        <T size={15}>{t('aboutText')}</T>
        <T size={13} color={colors.faint}>{`Dwaya v${Constants.expoConfig?.version ?? '1.0.0'}`}</T>
      </Card>
      <Btn
        label={t('resetApp')}
        icon="delete-forever"
        variant="ghost"
        size="sm"
        onPress={() => confirmAsk(t('resetConfirm'), t('delete'), t('cancel'), () => resetAll())}
      />

      <TimePickerModal
        visible={hoursPicker != null}
        initial={hoursPicker === 'close' ? settings.pharmacyClose : settings.pharmacyOpen}
        onClose={() => setHoursPicker(null)}
        onPick={(time) => {
          update(hoursPicker === 'close' ? { pharmacyClose: time } : { pharmacyOpen: time });
          setHoursPicker(null);
        }}
      />
    </Screen>
  );
}
