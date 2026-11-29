import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Header, Screen } from '../components/Screen';
import { Card, Icon, type IconName, Row, T } from '../components/ui';
import { getDb } from '../db/connection';
import { type AdherenceRow, adherenceReport } from '../db/repo';
import { useI18n } from '../i18n';
import { addDays, dateKey, slotsForDay } from '../lib/dates';
import type { ScreenProps } from '../navigation';
import { useStore } from '../store/useStore';
import { colors, radius, space } from '../theme';

/** The 30-day SQL report, then each of the last 7 days: useful for the pharmacist and the family. */
export default function HistoryScreen(_: ScreenProps<'History'>) {
  const { t, formatDate } = useI18n();
  const meds = useStore((s) => s.meds);
  const logs = useStore((s) => s.logs);
  const now = new Date();

  const days = Array.from({ length: 7 }, (_, i) => dateKey(addDays(now, -i)));

  const rows = days.map((day) => {
    const slots = slotsForDay(meds, logs, day, now).filter((s) => s.state !== 'upcoming');
    const items = slots.flatMap((s) =>
      s.meds.map((m) => {
        const log = logs[day]?.[s.time]?.[m.id];
        const status: 'taken' | 'skipped' | 'missed' | 'due' = log ? log.status : s.state === 'due' ? 'due' : 'missed';
        return { key: `${s.time}-${m.id}`, time: s.time, name: m.name, status };
      }),
    );
    return { day, items };
  });

  const ICON: Record<string, { icon: IconName; color: string; label: string }> = {
    taken: { icon: 'check-circle', color: colors.success, label: t('statusTaken') },
    skipped: { icon: 'minus-circle', color: colors.warning, label: t('statusSkipped') },
    missed: { icon: 'close-circle', color: colors.danger, label: t('statusMissed') },
    due: { icon: 'bell-ring', color: colors.accent, label: t('statusDue') },
  };

  return (
    <Screen header={<Header title={t('history')} />}>
      <ReportCard />
      {rows
        .filter((r) => r.items.length)
        .map((r) => (
          <Card key={r.day} style={{ gap: space.sm }}>
            <T size={17} weight="extrabold">
              {r.day === dateKey(now) ? `${t('today')} · ${formatDate(r.day, false)}` : formatDate(r.day)}
            </T>
            {r.items.map((it) => {
              const st = ICON[it.status];
              return (
                <Row key={it.key} gap={space.sm}>
                  <View style={{ backgroundColor: colors.primarySoft, borderRadius: radius.sm, paddingHorizontal: 8 }}>
                    <T size={14} weight="bold" color={colors.primaryDark}>
                      {it.time}
                    </T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T size={15} numberOfLines={1}>
                      {it.name}
                    </T>
                  </View>
                  <Icon name={st.icon} size={20} color={st.color} />
                  <T size={13} weight="bold" color={st.color}>
                    {st.label}
                  </T>
                </Row>
              );
            })}
          </Card>
        ))}
    </Screen>
  );
}

const percent = (r: AdherenceRow) => (r.due ? Math.round((r.taken / r.due) * 100) : 0);
const pctColor = (p: number) => (p >= 80 ? colors.success : p >= 50 ? colors.warning : colors.danger);
const PERIOD_KEY = { morning: 'periodMorning', afternoon: 'periodAfternoon', evening: 'periodEvening', night: 'periodNight' } as const;

/** Last 30 days, computed by one SQL query on the phone (src/db/repo.ts, adherenceReport). */
function ReportCard() {
  const { t } = useI18n();
  const meds = useStore((s) => s.meds);
  const version = useStore((s) => s.dataVersion);
  const [report, setReport] = useState<Awaited<ReturnType<typeof adherenceReport>> | null>(null);

  useEffect(() => {
    getDb()
      .then((db) => adherenceReport(db, { days: 30 }))
      .then(setReport)
      .catch((e) => console.warn('report', e));
  }, [meds, version]);

  if (!report) return null;
  const { overall, byMedicine, byPeriod } = report;
  if (!overall.due) {
    return (
      <Card style={{ alignItems: 'center' }}>
        <T size={16} weight="semibold" color={colors.muted} align="center">
          {t('reportNoData')}
        </T>
      </Card>
    );
  }
  const p = percent(overall);
  const periods = byPeriod.filter((r) => r.due > 0);
  const weakest = periods.length > 1 ? [...periods].sort((a, b) => percent(a) - percent(b))[0] : null;
  const showWeakest = weakest && weakest.missed + weakest.skipped > 0 && percent(weakest) < Math.max(...periods.map(percent));

  return (
    <Card style={{ gap: space.md }}>
      <T size={17} weight="extrabold">
        {t('report30')}
      </T>
      <Row gap={space.md}>
        <T size={48} weight="extrabold" color={pctColor(p)} style={{ lineHeight: 62 }}>
          {`${p}%`}
        </T>
        <T size={16} weight="semibold" color={colors.muted} style={{ flex: 1 }}>
          {t('reportTaken', { taken: overall.taken, due: overall.due })}
        </T>
      </Row>
      {showWeakest && weakest ? (
        <View style={{ backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: space.sm }}>
          <T size={15} weight="bold" color="#92400E">
            {t('reportWeakest', { p: t(PERIOD_KEY[weakest.key as keyof typeof PERIOD_KEY]) })}
          </T>
        </View>
      ) : null}
      <T size={15} weight="bold" color={colors.muted}>
        {t('reportByTime')}
      </T>
      {periods.map((r) => (
        <Bar key={r.key} label={t(PERIOD_KEY[r.key as keyof typeof PERIOD_KEY])} row={r} />
      ))}
      <T size={15} weight="bold" color={colors.muted}>
        {t('reportByMed')}
      </T>
      {byMedicine.map((r) => (
        <Bar key={r.key} label={r.label} row={r} />
      ))}
    </Card>
  );
}

function Bar({ label, row }: { label: string; row: AdherenceRow }) {
  const p = percent(row);
  return (
    <View style={{ gap: 2 }}>
      <Row gap={space.sm}>
        <T size={15} weight="semibold" numberOfLines={1} style={{ flex: 1 }}>
          {label}
        </T>
        <T size={14} weight="bold" color={pctColor(p)}>
          {`${p}%  ·  ${row.taken}/${row.due}`}
        </T>
      </Row>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' }}>
        <View style={{ width: `${p}%`, height: 10, borderRadius: 5, backgroundColor: pctColor(p) }} />
      </View>
    </View>
  );
}
