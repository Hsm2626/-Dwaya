import React from 'react';
import { View } from 'react-native';

import { useI18n } from '../i18n';
import { colors, radius, space } from '../theme';
import type { MedInfo } from '../types';
import { Banner, BulletList, Card, Icon, type IconName, Row, T } from './ui';

function Section({ icon, title, color, children }: { icon: IconName; title: string; color: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 4 }}>
      <Row gap={space.sm}>
        <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: color + '1F', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={20} color={color} />
        </View>
        <T size={17} weight="extrabold" color={color}>
          {title}
        </T>
      </Row>
      {children}
    </View>
  );
}

/** F1 result: what the medicine is for, how to take it, warnings, side effects, danger signs. */
export function InfoSheet({ info, allergyHits = [] }: { info: MedInfo; allergyHits?: string[] }) {
  const { t, dir } = useI18n();
  const alertReason = info.allergyAlert?.risk ? info.allergyAlert.reason : allergyHits.length ? t('allergyWarningForm', { items: allergyHits.join('، ') }) : '';

  return (
    <View style={{ gap: space.md }}>
      {info.source === 'example' ? (
        <View style={{ alignSelf: dir.alignStart, backgroundColor: colors.accent, borderRadius: radius.pill, paddingHorizontal: 12 }}>
          <T size={13} weight="bold" color="#3B2410">
            {t('exampleBadge')}
          </T>
        </View>
      ) : null}

      {alertReason ? (
        <Card tone="danger" style={{ gap: 4, borderWidth: 2, borderColor: colors.danger }}>
          <Row gap={space.sm}>
            <Icon name="alert-octagon" size={28} color={colors.danger} />
            <T size={19} weight="extrabold" color={colors.dangerDark}>
              {t('allergyAlertTitle')}
            </T>
          </Row>
          <T size={16} weight="semibold" color={colors.dangerDark}>
            {alertReason}
          </T>
        </Card>
      ) : null}

      <Card style={{ gap: space.lg }}>
        {info.activeIngredients.length ? (
          <View>
            <T size={13} weight="bold" color={colors.muted}>
              {t('activeIngredients')}
            </T>
            <T size={16} weight="semibold" style={{ marginTop: -4, writingDirection: 'ltr' }}>
              {info.activeIngredients.join(', ')}
            </T>
          </View>
        ) : null}
        {info.purpose ? (
          <Section icon="target" title={t('purpose')} color={colors.primary}>
            <T size={16}>{info.purpose}</T>
          </Section>
        ) : null}
        {info.howToTake ? (
          <Section icon="clock-check-outline" title={t('howToTake')} color="#2563EB">
            <T size={16}>{info.howToTake}</T>
          </Section>
        ) : null}
        {info.warnings.length ? (
          <Section icon="alert" title={t('warnings')} color={colors.warning}>
            <BulletList items={info.warnings} />
          </Section>
        ) : null}
        {info.sideEffects.length ? (
          <Section icon="emoticon-sick-outline" title={t('sideEffects')} color="#7C3AED">
            <BulletList items={info.sideEffects} />
          </Section>
        ) : null}
        {info.stopAndCall.length ? (
          <Section icon="phone-alert" title={t('stopAndCall')} color={colors.danger}>
            <BulletList items={info.stopAndCall} icon="alert-circle-outline" color={colors.danger} />
          </Section>
        ) : null}
      </Card>

      {info.confidence === 'low' ? <Banner icon="image-off-outline" tone="warning" text={t('confidenceLow')} /> : null}
      <Banner icon="information-outline" tone="info" text={t('disclaimer')} />
    </View>
  );
}
