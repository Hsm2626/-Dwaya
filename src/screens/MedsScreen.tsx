import React from 'react';
import { View } from 'react-native';

import { PillAvatar } from '../components/PillAvatar';
import { usePinGuard } from '../components/Providers';
import { Header, Screen } from '../components/Screen';
import { Btn, Card, Icon, Row, T } from '../components/ui';
import { useI18n } from '../i18n';
import { dateKey, daysLeft } from '../lib/dates';
import { doseLine } from '../lib/reminderText';
import type { ScreenProps } from '../navigation';
import { useStore } from '../store/useStore';
import { colors, radius, space } from '../theme';
import type { Medication } from '../types';

export function durationLabel(med: Medication, t: ReturnType<typeof useI18n>['t'], formatDate: ReturnType<typeof useI18n>['formatDate']): string {
  const today = dateKey();
  if (med.startDate > today) return t('startsOn', { date: formatDate(med.startDate, false) });
  const left = daysLeft(med, today);
  if (left == null) return t('ongoing');
  if (left <= 0) return t('finished');
  if (left === 1) return t('lastDay');
  return t('daysLeft', { n: left });
}

export default function MedsScreen({ navigation }: ScreenProps<'Meds'>) {
  const { t, lang, formatDate } = useI18n();
  const meds = useStore((s) => s.meds);
  const guard = usePinGuard();
  const today = dateKey();
  const sorted = [...meds].sort((a, b) => {
    const fa = (daysLeft(a, today) ?? 1) <= 0 ? 1 : 0;
    const fb = (daysLeft(b, today) ?? 1) <= 0 ? 1 : 0;
    return fa - fb || a.name.localeCompare(b.name);
  });

  return (
    <Screen
      header={<Header title={t('myMeds')} />}
      footer={<Btn label={t('addMed')} icon="plus" size="lg" onPress={() => guard(() => navigation.navigate('EditMed', {}))} />}
    >
      {sorted.length === 0 ? (
        <Card style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xl }}>
          <Icon name="pill" size={48} color={colors.primary} />
          <T size={18} weight="bold" align="center">
            {t('noMedsTitle')}
          </T>
          <T size={15} color={colors.muted} align="center">
            {t('noMedsBody')}
          </T>
        </Card>
      ) : null}
      {sorted.map((m) => {
        const finished = (daysLeft(m, today) ?? 1) <= 0;
        return (
          <Card key={m.id} onPress={() => navigation.navigate('MedDetail', { id: m.id })} style={{ opacity: finished ? 0.55 : 1 }}>
            <Row align="flex-start">
              <PillAvatar med={m} size={64} />
              <View style={{ flex: 1, gap: 2 }}>
                <T size={19} weight="extrabold" numberOfLines={2}>
                  {m.name}
                </T>
                <T size={15} color={colors.primaryDark} weight="semibold" style={{ marginTop: -4 }}>
                  {doseLine(m, lang)}
                </T>
                <Row gap={6} style={{ flexWrap: 'wrap', marginTop: 4 }}>
                  {m.times.map((time) => (
                    <View key={time} style={{ backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 10 }}>
                      <T size={14} weight="bold" color={colors.primaryDark}>
                        {time}
                      </T>
                    </View>
                  ))}
                </Row>
                <Row gap={space.md} style={{ marginTop: 4 }}>
                  <Row gap={4}>
                    <Icon name="calendar-range" size={16} color={colors.muted} />
                    <T size={13} color={colors.muted}>
                      {durationLabel(m, t, formatDate)}
                    </T>
                  </Row>
                  {m.info ? <Icon name="file-document-check-outline" size={18} color={colors.success} /> : null}
                  {m.voiceUri ? <Icon name="microphone" size={18} color={colors.accent} /> : null}
                </Row>
              </View>
            </Row>
          </Card>
        );
      })}
    </Screen>
  );
}
