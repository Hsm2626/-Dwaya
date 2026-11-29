import React, { useState } from 'react';
import { Image, Platform, View } from 'react-native';

import { Field } from '../components/Field';
import { LanguagePicker } from '../components/LanguagePicker';
import { Header, Screen } from '../components/Screen';
import { Banner, Btn, Card, Chip, ChipWrap, Row, T } from '../components/ui';
import { ALLERGIES } from '../data/allergies';
import { useI18n } from '../i18n';
import { addDays, dateKey } from '../lib/dates';
import { requestNotificationPermission } from '../lib/notifications';
import type { ScreenProps } from '../navigation';
import { useStore } from '../store/useStore';
import { colors, radius, space } from '../theme';

const TOTAL = 4;

/** First run, done once by the pharmacist at the counter. */
export default function SetupScreen(_: ScreenProps<'Setup'>) {
  const { t, lang, dir } = useI18n();
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const [step, setStep] = useState(0);
  const [notif, setNotif] = useState<boolean | null>(null);

  const next = () => setStep((s) => Math.min(TOTAL - 1, s + 1));
  const back = () => setStep((s) => Math.max(0, s - 1));
  const finish = () =>
    update({ setupDone: true, subscriptionUntil: dateKey(addDays(new Date(), 30)), pin: /^\d{4}$/.test(settings.pin) ? settings.pin : '0000' });

  const dots = (
    <View style={{ flexDirection: dir.row, gap: 6, justifyContent: 'center', marginBottom: space.sm }}>
      {Array.from({ length: TOTAL }, (_, i) => (
        <View key={i} style={{ width: i === step ? 28 : 10, height: 10, borderRadius: 5, backgroundColor: i <= step ? colors.primary : colors.border }} />
      ))}
    </View>
  );

  const titles = [t('welcomeTitle'), t('setupPatientTitle'), t('setupPharmacyTitle'), t('setupFinishTitle')];

  return (
    <Screen
      header={step > 0 ? <Header title={titles[step]} subtitle={t('step', { n: step + 1, total: TOTAL })} onBack={back} /> : undefined}
      footer={
        <View style={{ gap: space.sm }}>
          {dots}
          {step < TOTAL - 1 ? (
            <Btn label={step === 0 ? t('start') : t('next')} icon={step === 0 ? 'rocket-launch' : undefined} size="lg" onPress={next} />
          ) : (
            <Btn label={t('finish')} icon="check-bold" size="lg" variant="pharmacy" onPress={finish} />
          )}
        </View>
      }
    >
      {step === 0 ? (
        <View style={{ gap: space.lg, paddingTop: space.xl }}>
          <View style={{ alignItems: 'center', gap: space.sm }}>
            <Image source={require('../../assets/icon.png')} style={{ width: 112, height: 112, borderRadius: 30 }} />
            <T size={34} weight="extrabold" color={colors.primaryDark} align="center">
              {t('appName')}
            </T>
            <T size={18} weight="semibold" align="center" style={{ marginTop: -10 }}>
              {t('welcomeBody')}
            </T>
          </View>
          <T size={17} weight="bold" color={colors.muted}>
            {t('chooseLanguage')}
          </T>
          <LanguagePicker />
          <Card tone="soft">
            <T size={15} color={colors.primaryDark}>
              {t('setupBy')}
            </T>
          </Card>
        </View>
      ) : null}

      {step === 1 ? (
        <View style={{ gap: space.lg }}>
          <Field label={t('patientName')} value={settings.patientName} onChangeText={(v) => update({ patientName: v })} hint={t('patientNameHint')} />
          <T size={15} weight="semibold" color={colors.muted}>
            {t('allergies')}
          </T>
          <ChipWrap>
            {ALLERGIES.map((a) => {
              const on = settings.allergies.includes(a.id);
              return (
                <Chip
                  key={a.id}
                  label={a.label[lang]}
                  selected={on}
                  onPress={() => update({ allergies: on ? settings.allergies.filter((x) => x !== a.id) : [...settings.allergies, a.id] })}
                />
              );
            })}
          </ChipWrap>
          <Field label={`${t('otherAllergies')} (${t('optional')})`} value={settings.otherAllergies} onChangeText={(v) => update({ otherAllergies: v })} />
        </View>
      ) : null}

      {step === 2 ? (
        <View style={{ gap: space.lg }}>
          <Field label={t('pharmacyName')} value={settings.pharmacyName} onChangeText={(v) => update({ pharmacyName: v })} placeholder={t('myPharmacy')} />
          <Field label={t('pharmacyPhone')} value={settings.pharmacyPhone} onChangeText={(v) => update({ pharmacyPhone: v })} keyboardType="phone-pad" forceLtr />
          <Field
            label={t('ambulanceNumber')}
            value={settings.ambulanceNumber}
            onChangeText={(v) => update({ ambulanceNumber: v })}
            keyboardType="phone-pad"
            hint={t('ambulanceHint')}
            forceLtr
          />
        </View>
      ) : null}

      {step === 3 ? (
        <View style={{ gap: space.lg }}>
          <Card style={{ gap: space.md }}>
            <T size={16}>{t('setupPinBody')}</T>
            <Field
              label={t('newPin')}
              value={settings.pin}
              onChangeText={(v) => update({ pin: v.replace(/\D/g, '').slice(0, 4) })}
              keyboardType="number-pad"
              forceLtr
              maxLength={4}
            />
          </Card>
          <Card style={{ gap: space.md }}>
            <Row>
              <View style={{ width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <T size={28}>🔔</T>
              </View>
              <View style={{ flex: 1 }}>
                <T size={16} weight="bold">
                  {t('allowNotifications')}
                </T>
                <T size={14} color={colors.muted} style={{ marginTop: -4 }}>
                  {t('notifWhy')}
                </T>
              </View>
            </Row>
            {notif ? (
              <Banner icon="check-circle" tone="success" text={t('notifOn')} />
            ) : (
              <Btn label={t('allowNotifications')} icon="bell-ring" variant="soft" onPress={async () => setNotif(await requestNotificationPermission(lang))} />
            )}
            {notif === false && Platform.OS !== 'web' ? <Banner icon="alert" tone="warning" text={t('notifOff')} /> : null}
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}
