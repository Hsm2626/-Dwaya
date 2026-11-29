import React from 'react';
import { Pressable, View } from 'react-native';

import { Header, Screen } from '../components/Screen';
import { Banner, Btn, Card, Icon, Row, T, tap } from '../components/ui';
import { allergyLabel } from '../data/allergies';
import { useI18n } from '../i18n';
import { dateKey, isActiveOn, isOpenNow } from '../lib/dates';
import { callNumber, prettyNumber } from '../lib/phone';
import { doseLine } from '../lib/reminderText';
import type { ScreenProps } from '../navigation';
import { useStore } from '../store/useStore';
import { colors, radius, shadow, space } from '../theme';

/** F2: one screen per emergency button. Big call button plus the medical card for the responder. */
export default function EmergencyScreen({ navigation, route }: ScreenProps<'Emergency'>) {
  const { t, lang } = useI18n();
  const settings = useStore((s) => s.settings);
  const meds = useStore((s) => s.meds);
  const isPharmacy = route.params.kind === 'pharmacy';

  const number = isPharmacy ? settings.pharmacyPhone : settings.ambulanceNumber;
  const title = isPharmacy ? settings.pharmacyName.trim() || t('myPharmacy') : t('ambulanceTitle');
  const color = isPharmacy ? colors.pharmacy : colors.danger;
  const soft = isPharmacy ? colors.pharmacySoft : colors.dangerSoft;
  const open = isOpenNow(settings.pharmacyOpen, settings.pharmacyClose);
  const today = dateKey();
  const current = meds.filter((m) => isActiveOn(m, today));
  const allergies = [...settings.allergies.map((a) => allergyLabel(a, lang)), ...settings.otherAllergies.split(/[,،\n]/).map((x) => x.trim())].filter(Boolean);

  return (
    <Screen header={<Header title={isPharmacy ? t('callPharmacy') : t('callAmbulance')} />}>
      <View style={{ alignItems: 'center', gap: space.sm, marginTop: space.sm }}>
        <View style={{ width: 120, height: 120, borderRadius: 60, backgroundColor: soft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={isPharmacy ? 'phone' : 'ambulance'} size={64} color={color} />
        </View>
        <T size={24} weight="extrabold" align="center">
          {title}
        </T>
        <T size={30} weight="extrabold" color={color} align="center" style={{ writingDirection: 'ltr' }}>
          {prettyNumber(number)}
        </T>
        <T size={16} color={colors.muted} align="center">
          {isPharmacy ? t('emergencyHintPharmacy') : t('emergencyHintAmbulance')}
        </T>
      </View>

      {!number.trim() ? <Banner icon="phone-off" tone="warning" text={t('noPharmacyNumber')} /> : null}

      {isPharmacy && !open && number.trim() ? (
        <View style={{ gap: space.sm }}>
          <Banner icon="store-clock" tone="warning" text={`${t('pharmacyClosed', { open: settings.pharmacyOpen })} ${t('closedUseAmbulance')}`} />
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('callNow')}
        disabled={!number.trim()}
        onPress={() => {
          tap();
          callNumber(number);
        }}
        style={({ pressed }) => [
          {
            backgroundColor: color,
            borderRadius: radius.xl,
            minHeight: 110,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            transform: [{ scale: pressed ? 0.97 : 1 }],
            opacity: number.trim() ? 1 : 0.45,
          },
          shadow.raised,
        ]}
      >
        <Icon name="phone-in-talk" size={44} color={colors.white} />
        <T size={26} weight="extrabold" color={colors.white} align="center">
          {t('callNow')}
        </T>
      </Pressable>

      {isPharmacy && !open ? <Btn label={`${t('callAmbulance')} (${settings.ambulanceNumber})`} icon="ambulance" variant="danger" onPress={() => navigation.replace('Emergency', { kind: 'ambulance' })} /> : null}

      {/* Medical card for whoever answers the phone */}
      <Card style={{ gap: space.sm, borderWidth: 2, borderColor: soft }}>
        <Row gap={space.sm}>
          <Icon name="card-account-details" size={26} color={color} />
          <T size={18} weight="extrabold">
            {t('medicalCard')}
          </T>
        </Row>
        <T size={14} color={colors.muted} style={{ marginTop: -6 }}>
          {t('medicalCardHint')}
        </T>
        <InfoLine label={t('patient')} value={settings.patientName || '-'} />
        <InfoLine label={t('allergiesLabel')} value={allergies.length ? allergies.join('، ') : t('noneKnown')} danger={allergies.length > 0} />
        <View style={{ gap: 2 }}>
          <T size={14} weight="bold" color={colors.muted}>
            {t('currentMeds')}
          </T>
          {current.length ? (
            current.map((m) => (
              <T key={m.id} size={16}>
                {`• ${m.name}: ${doseLine(m, lang)} (${m.times.join(' · ')})`}
              </T>
            ))
          ) : (
            <T size={16}>-</T>
          )}
        </View>
      </Card>

      {!isPharmacy ? (
        <View style={{ gap: space.sm }}>
          <T size={15} weight="bold" color={colors.muted}>
            {t('otherNumbers')}
          </T>
          <Row gap={space.sm}>
            <SmallCall label={t('civilProtection')} number="150" onPress={() => callNumber('150')} />
            <SmallCall label={t('police')} number="19" onPress={() => callNumber('19')} />
            <SmallCall label={t('gendarmerie')} number="177" onPress={() => callNumber('177')} />
          </Row>
        </View>
      ) : null}
    </Screen>
  );
}

function InfoLine({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <View>
      <T size={14} weight="bold" color={colors.muted}>
        {label}
      </T>
      <T size={17} weight="semibold" color={danger ? colors.danger : colors.text} style={{ marginTop: -4 }}>
        {value}
      </T>
    </View>
  );
}

function SmallCall({ label, number, onPress }: { label: string; number: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [{ flex: 1, backgroundColor: colors.card, borderRadius: radius.md, padding: space.sm, alignItems: 'center', transform: [{ scale: pressed ? 0.96 : 1 }] }, shadow.card]}
    >
      <T size={20} weight="extrabold" align="center">
        {number}
      </T>
      <T size={12} color={colors.muted} align="center" numberOfLines={1} style={{ marginTop: -4 }}>
        {label}
      </T>
    </Pressable>
  );
}
