import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useMemo, useState } from 'react';
import { Image, View } from 'react-native';

import { useToast } from '../components/Providers';
import { PillAvatar } from '../components/PillAvatar';
import { Header, Screen } from '../components/Screen';
import { Banner, Btn, Card, Icon, type IconName, Row, T } from '../components/ui';
import { getDb } from '../db/connection';
import * as repo from '../db/repo';
import { useI18n } from '../i18n';
import { fingerprintFromUri } from '../lib/boxImage';
import { dateKey, slotsForDay } from '../lib/dates';
import { type MatchResult, matchBox } from '../lib/fingerprint';
import { doseText, nameFor } from '../lib/reminderText';
import { speak, stopSpeaking } from '../lib/speech';
import type { ScreenProps } from '../navigation';
import { useStore } from '../store/useStore';
import { colors, radius, space } from '../theme';
import type { Lang, Medication } from '../types';

type Tone = 'success' | 'danger' | 'warning' | 'info';

interface Verdict {
  tone: Tone;
  title: string;
  say: string;
  med?: Medication;
  match: MatchResult;
}

const TONES: Record<Tone, { bg: string; fg: string; icon: IconName }> = {
  success: { bg: colors.success, fg: colors.white, icon: 'check-bold' },
  danger: { bg: colors.danger, fg: colors.white, icon: 'close-thick' },
  warning: { bg: colors.warning, fg: colors.white, icon: 'help' },
  info: { bg: colors.primary, fg: colors.white, icon: 'pill' },
};

/** Turns the match into what the patient hears, depending on which medicines are due now. */
function decide(match: MatchResult, meds: Medication[], expected: Medication[], lang: Lang, t: ReturnType<typeof useI18n>['t']): Verdict {
  if (match.kind === 'none') return { tone: 'danger', title: t('boxUnknownTitle'), say: t('boxUnknownSay'), match };
  const med = meds.find((m) => m.id === match.ranking[0]?.medicineId);
  if (match.kind === 'unsure' || !med) return { tone: 'warning', title: t('boxUnsureTitle'), say: t('boxUnsureSay'), med, match };
  const vars = { name: nameFor(med, lang), dose: doseText(med.doseAmount, med.unit, lang) };
  if (!expected.length) return { tone: 'info', title: t('boxIsTitle', { name: med.name }), say: t('boxIsSay', vars), med, match };
  if (expected.some((e) => e.id === med.id)) return { tone: 'success', title: t('boxYesTitle'), say: t('boxYesSay', vars), med, match };
  const look = expected.map((e) => nameFor(e, lang)).join(lang === 'dj' || lang === 'ar' ? ' و ' : ' / ');
  return { tone: 'danger', title: t('boxWrongTitle'), say: t('boxWrongSay', { ...vars, expected: look }), med, match };
}

/** "Show me the box": the patient photographs a box and hears whether it is the right medicine. Works offline. */
export default function BoxCheckScreen({ route }: ScreenProps<'BoxCheck'>) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const meds = useStore((s) => s.meds);
  const logs = useStore((s) => s.logs);
  const settings = useStore((s) => s.settings);
  const [hasRefs, setHasRefs] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);

  // The medicines the patient should take now: passed by the reminder screen, or what is due on Home.
  const expected = useMemo(() => {
    const ids = route.params?.ids;
    if (ids) return meds.filter((m) => ids.includes(m.id));
    const now = new Date();
    return slotsForDay(meds, logs, dateKey(now), now)
      .filter((s) => s.state === 'due')
      .flatMap((s) => s.pending);
  }, [meds, logs, route.params?.ids]);

  useEffect(() => {
    getDb()
      .then(repo.listFingerprints)
      .then((r) => setHasRefs(r.some((f) => meds.some((m) => m.id === f.medicineId))))
      .catch(() => setHasRefs(false));
    return () => stopSpeaking();
  }, [meds]);

  const check = async () => {
    stopSpeaking();
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      toast(t('cameraDenied'), 'info');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (res.canceled || !res.assets?.[0]) return;
    const uri = res.assets[0].uri;
    setPhoto(uri);
    setVerdict(null);
    setBusy(true);
    try {
      const [query, refs] = await Promise.all([fingerprintFromUri(uri), getDb().then(repo.listFingerprints)]);
      const mine = refs.filter((r) => meds.some((m) => m.id === r.medicineId));
      const v = decide(matchBox(query, mine), meds, expected, lang, t);
      setVerdict(v);
      speak(v.say, lang, settings.speechRate);
    } catch (e) {
      console.warn('box check', e);
      toast(t('boxUnsureSay'), 'info');
    } finally {
      setBusy(false);
    }
  };

  const tone = verdict ? TONES[verdict.tone] : null;
  const [d1, d2] = verdict?.match.ranking ?? [];

  return (
    <Screen header={<Header title={t('boxCheck')} subtitle={t('boxCheckSub')} />}>
      {hasRefs === false ? <Banner icon="image-off-outline" tone="warning" text={t('boxNoPhotos')} /> : null}

      {expected.length ? (
        <Card style={{ gap: space.sm }}>
          <T size={16} weight="bold" color={colors.muted}>
            {t('boxDueNow')}
          </T>
          {expected.map((m) => (
            <Row key={m.id} gap={space.md}>
              <PillAvatar med={m} size={56} />
              <View style={{ flex: 1 }}>
                <T size={18} weight="extrabold" numberOfLines={1}>
                  {m.name}
                </T>
                <T size={15} color={colors.primaryDark}>
                  {doseText(m.doseAmount, m.unit, lang)}
                </T>
              </View>
            </Row>
          ))}
        </Card>
      ) : null}

      {verdict && tone ? (
        <View style={{ borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.card }}>
          <View style={{ backgroundColor: tone.bg, padding: space.lg, alignItems: 'center', gap: space.xs }}>
            <Icon name={tone.icon} size={48} color={tone.fg} />
            <T size={26} weight="extrabold" color={tone.fg} align="center">
              {verdict.title}
            </T>
          </View>
          <View style={{ padding: space.lg, gap: space.md }}>
            <Row gap={space.md} align="flex-start">
              <PhotoBox uri={photo} label={t('boxYourPhoto')} />
              {verdict.med?.photoUri ? <PhotoBox uri={verdict.med.photoUri} label={verdict.med.name} /> : null}
            </Row>
            <T size={18} weight="semibold" align="center">
              {verdict.say}
            </T>
            {d1 ? (
              <T size={12} color={colors.faint} align="center">
                {t('boxScore', { d: d1.distance.toFixed(2), d2: d2 ? d2.distance.toFixed(2) : '-' })}
              </T>
            ) : null}
            <Btn label={t('replay')} icon="volume-high" variant="soft" onPress={() => speak(verdict.say, lang, settings.speechRate)} />
          </View>
        </View>
      ) : (
        <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
          <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={busy ? 'progress-clock' : 'package-variant-closed'} size={52} color={colors.primary} />
          </View>
          <T size={18} weight="semibold" align="center" color={colors.muted}>
            {busy ? t('boxChecking') : t('boxCheckHint')}
          </T>
        </Card>
      )}

      <Btn label={verdict ? t('boxTryAgain') : t('boxTakePhoto')} icon="camera" size="xl" loading={busy} disabled={hasRefs === false} onPress={check} />
    </Screen>
  );
}

function PhotoBox({ uri, label }: { uri: string | null | undefined; label: string }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      {uri ? (
        <Image source={{ uri }} style={{ width: '100%', aspectRatio: 1, borderRadius: radius.md, backgroundColor: colors.border }} resizeMode="cover" />
      ) : (
        <View style={{ width: '100%', aspectRatio: 1, borderRadius: radius.md, backgroundColor: colors.border }} />
      )}
      <T size={13} weight="bold" color={colors.muted} align="center" numberOfLines={1}>
        {label}
      </T>
    </View>
  );
}
