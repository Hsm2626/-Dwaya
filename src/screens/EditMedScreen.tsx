import * as ImagePicker from 'expo-image-picker';
import React, { useMemo, useState } from 'react';
import { Image, Pressable, View } from 'react-native';

import { Field } from '../components/Field';
import { PillAvatar } from '../components/PillAvatar';
import { useToast } from '../components/Providers';
import { Header, Screen } from '../components/Screen';
import { TimePickerModal } from '../components/TimePickerModal';
import { Banner, Btn, Card, Chip, ChipWrap, Icon, Row, SectionTitle, Stepper, T, tap } from '../components/ui';
import { VoiceRecorder } from '../components/VoiceRecorder';
import { findAllergyMatches } from '../data/allergies';
import { UNITS } from '../data/units';
import { useI18n } from '../i18n';
import { addDays, dateKey, sortTimes } from '../lib/dates';
import { persistFile } from '../lib/files';
import { uid } from '../lib/phone';
import { doseText, reminderSentence } from '../lib/reminderText';
import { speak } from '../lib/speech';
import { transliterate } from '../lib/transliterate';
import type { ScreenProps } from '../navigation';
import { useStore } from '../store/useStore';
import { colors, pillColors, radius, space } from '../theme';
import type { FoodRel, Medication, UnitId } from '../types';

const FOODS: { id: FoodRel; key: 'foodAny' | 'foodBefore' | 'foodAfter' | 'foodWith' | 'foodEmpty'; icon: 'silverware' | 'silverware-fork-knife' | 'food-off' }[] = [
  { id: 'before', key: 'foodBefore', icon: 'silverware-fork-knife' },
  { id: 'with', key: 'foodWith', icon: 'silverware-fork-knife' },
  { id: 'after', key: 'foodAfter', icon: 'silverware-fork-knife' },
  { id: 'empty', key: 'foodEmpty', icon: 'food-off' },
  { id: 'any', key: 'foodAny', icon: 'silverware' },
];

const PRESET_TIMES: Record<number, string[]> = {
  1: ['08:00'],
  2: ['08:00', '20:00'],
  3: ['08:00', '14:00', '20:00'],
  4: ['08:00', '12:00', '16:00', '20:00'],
};

export default function EditMedScreen({ navigation, route }: ScreenProps<'EditMed'>) {
  const { t, lang, dir } = useI18n();
  const toast = useToast();
  const settings = useStore((s) => s.settings);
  const existing = useStore((s) => s.meds.find((m) => m.id === route.params?.id));
  const upsertMed = useStore((s) => s.upsertMed);
  const scanned = route.params?.info;

  const today = dateKey();
  const [name, setName] = useState(existing?.name ?? scanned?.name ?? '');
  const [spokenName, setSpokenName] = useState(existing?.spokenName ?? scanned?.spokenName ?? (scanned?.name ? transliterate(scanned.name) : ''));
  const [spokenTouched, setSpokenTouched] = useState(!!existing?.spokenName || !!scanned?.spokenName);
  const [photoUri, setPhotoUri] = useState(existing?.photoUri ?? route.params?.photoUri);
  const [color, setColor] = useState(existing?.color ?? pillColors[0].hex);
  const [doseAmount, setDoseAmount] = useState(existing?.doseAmount ?? scanned?.suggested?.doseAmount ?? 1);
  const [unit, setUnit] = useState<UnitId>(existing?.unit ?? scanned?.suggested?.unit ?? 'pill');
  const [food, setFood] = useState<FoodRel>(existing?.food ?? scanned?.suggested?.food ?? 'any');
  const [times, setTimes] = useState<string[]>(existing?.times ?? PRESET_TIMES[scanned?.suggested?.timesPerDay ?? 0] ?? ['08:00']);
  const [ongoing, setOngoing] = useState(existing ? existing.durationDays == null : false);
  const [days, setDays] = useState(existing?.durationDays ?? 7);
  const [startDate, setStartDate] = useState(existing?.startDate ?? today);
  const [voiceUri, setVoiceUri] = useState(existing?.voiceUri);
  const [note, setNote] = useState(existing?.note ?? '');
  const info = existing?.info ?? scanned;

  const [picker, setPicker] = useState<{ visible: boolean; index: number | null }>({ visible: false, index: null });

  const hits = useMemo(
    () => findAllergyMatches([name, ...(info?.activeIngredients ?? [])], settings.allergies, settings.otherAllergies, lang),
    [name, info, settings.allergies, settings.otherAllergies, lang],
  );

  const onName = (v: string) => {
    setName(v);
    if (!spokenTouched) setSpokenName(transliterate(v));
  };

  const pickPhoto = async (source: 'camera' | 'library') => {
    const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : { granted: true };
    if (!perm.granted) {
      toast(t('cameraDenied'), 'info');
      return;
    }
    const res =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6, allowsEditing: true, aspect: [1, 1] })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6, allowsEditing: true, aspect: [1, 1] });
    if (!res.canceled && res.assets[0]) setPhotoUri(res.assets[0].uri);
  };

  const preview: Medication = {
    id: existing?.id ?? 'preview',
    name: name || '...',
    spokenName,
    doseAmount,
    unit,
    food,
    times,
    startDate,
    durationDays: ongoing ? null : days,
    color,
    photoUri,
    createdAt: '',
  };

  const save = async () => {
    if (!name.trim()) {
      toast(t('nameRequired'), 'info');
      return;
    }
    if (!times.length) {
      toast(t('timesRequired'), 'info');
      return;
    }
    const storedPhoto = photoUri && photoUri !== existing?.photoUri ? await persistFile(photoUri, 'box', 'jpg') : photoUri;
    const med: Medication = {
      ...preview,
      id: existing?.id ?? uid(),
      name: name.trim(),
      spokenName: spokenName.trim(),
      times: sortTimes(times),
      photoUri: storedPhoto,
      voiceUri,
      note: note.trim() || undefined,
      info,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    upsertMed(med);
    toast(t('saved'));
    if (existing) navigation.goBack();
    else navigation.reset({ index: 1, routes: [{ name: 'Home' }, { name: 'Meds' }] });
  };

  return (
    <Screen
      header={<Header title={existing ? t('editMed') : t('newMed')} />}
      footer={<Btn label={t('save')} icon="content-save" size="lg" onPress={save} />}
    >
      {/* Photo and colour */}
      <Card style={{ gap: space.md }}>
        <Row align="center">
          <Pressable onPress={() => pickPhoto('camera')}>
            {photoUri ? (
              <Image source={{ uri: photoUri }} style={{ width: 96, height: 96, borderRadius: radius.lg, borderWidth: 3, borderColor: color }} />
            ) : (
              <View style={{ width: 96, height: 96, borderRadius: radius.lg, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderColor: colors.primary }}>
                <Icon name="camera-plus" size={38} color={colors.primary} />
              </View>
            )}
          </Pressable>
          <View style={{ flex: 1 }}>
            <T size={17} weight="bold">
              {t('photo')}
            </T>
            <T size={14} color={colors.muted} style={{ marginTop: -4 }}>
              {t('photoHint')}
            </T>
          </View>
        </Row>
        <Row gap={space.sm}>
          <View style={{ flex: 1 }}>
            <Btn label={t('takePhoto')} icon="camera" size="sm" variant="soft" onPress={() => pickPhoto('camera')} />
          </View>
          <View style={{ flex: 1 }}>
            <Btn label={t('fromGallery')} icon="image" size="sm" variant="outline" onPress={() => pickPhoto('library')} />
          </View>
        </Row>
        <T size={15} weight="semibold" color={colors.muted}>
          {t('pillColor')}
        </T>
        <View style={{ flexDirection: dir.row, flexWrap: 'wrap', gap: 10 }}>
          {pillColors.map((c) => (
            <Pressable
              key={c.id}
              accessibilityLabel={c.id}
              onPress={() => {
                tap();
                setColor(c.hex);
              }}
              style={{
                width: 42,
                height: 42,
                borderRadius: 21,
                backgroundColor: c.hex,
                borderWidth: color === c.hex ? 4 : 1.5,
                borderColor: color === c.hex ? colors.primary : colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {color === c.hex ? <Icon name="check" size={20} color={c.id === 'white' || c.id === 'yellow' ? colors.primaryDark : colors.white} /> : null}
            </Pressable>
          ))}
        </View>
      </Card>

      {info ? <Banner icon="file-document-check-outline" tone="success" text={`${t('fromScan')} ✓`} /> : null}
      {hits.length ? <Banner icon="alert-octagon" tone="danger" text={t('allergyWarningForm', { items: hits.join('، ') })} /> : null}

      {/* Names */}
      <Field label={t('medName')} value={name} onChangeText={onName} placeholder="Doliprane 1000 mg" forceLtr />
      <Field
        label={t('spokenName')}
        value={spokenName}
        onChangeText={(v) => {
          setSpokenName(v);
          setSpokenTouched(true);
        }}
        placeholder="دوليبران"
        hint={t('spokenNameHint')}
        forceRtl
      />

      {/* Dose */}
      <SectionTitle icon="pill">{t('dose')}</SectionTitle>
      <Card style={{ gap: space.md, alignItems: 'center' }}>
        <Stepper value={doseAmount} step={0.5} min={0.5} max={60} onChange={setDoseAmount} format={(v) => (lang === 'fr' ? String(v).replace('.', ',') : String(v))} />
        <T size={18} weight="bold" color={colors.primaryDark} align="center">
          {doseText(doseAmount, unit, lang)}
        </T>
        <ChipWrap>
          {UNITS.map((u) => (
            <Chip key={u.id} label={u.forms[lang].s} selected={unit === u.id} onPress={() => setUnit(u.id)} />
          ))}
        </ChipWrap>
      </Card>

      {/* Food */}
      <SectionTitle icon="silverware-fork-knife">{t('food')}</SectionTitle>
      <ChipWrap>
        {FOODS.map((f) => (
          <Chip key={f.id} label={t(f.key)} selected={food === f.id} onPress={() => setFood(f.id)} />
        ))}
      </ChipWrap>

      {/* Times */}
      <SectionTitle icon="clock-outline">{t('times')}</SectionTitle>
      <Card style={{ gap: space.md }}>
        <ChipWrap>
          {[1, 2, 3, 4].map((n) => (
            <Chip key={n} label={t('perDay', { n })} selected={times.join() === PRESET_TIMES[n].join()} onPress={() => setTimes(PRESET_TIMES[n])} />
          ))}
        </ChipWrap>
        <View style={{ flexDirection: dir.row, flexWrap: 'wrap', gap: space.sm }}>
          {sortTimes(times).map((time) => (
            <View key={time} style={{ flexDirection: dir.row, alignItems: 'center', backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 4 }}>
              <Pressable onPress={() => setPicker({ visible: true, index: times.indexOf(time) })} style={{ paddingHorizontal: 12, paddingVertical: 6 }}>
                <T size={20} weight="extrabold" color={colors.white}>
                  {time}
                </T>
              </Pressable>
              <Pressable
                accessibilityLabel={t('delete')}
                onPress={() => {
                  tap();
                  setTimes((ts) => ts.filter((x) => x !== time));
                }}
                style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name="close" size={18} color={colors.white} />
              </Pressable>
            </View>
          ))}
        </View>
        <Btn label={t('addTime')} icon="clock-plus-outline" variant="outline" size="sm" onPress={() => setPicker({ visible: true, index: null })} />
      </Card>

      {/* Duration */}
      <SectionTitle icon="calendar-range">{t('duration')}</SectionTitle>
      <Card style={{ gap: space.md }}>
        <ChipWrap>
          <Chip label={t('fixedDays')} selected={!ongoing} onPress={() => setOngoing(false)} />
          <Chip label={t('ongoingToggle')} selected={ongoing} onPress={() => setOngoing(true)} />
        </ChipWrap>
        {!ongoing ? (
          <View style={{ alignItems: 'center', gap: 4 }}>
            <Stepper value={days} min={1} max={365} onChange={setDays} />
            <T size={15} color={colors.muted}>
              {t('days')}
            </T>
          </View>
        ) : null}
        <Row gap={space.sm}>
          <T size={15} weight="semibold" color={colors.muted}>
            {t('startDate')}
          </T>
          <Chip label={t('today')} selected={startDate === today} onPress={() => setStartDate(today)} />
          <Chip label={t('tomorrow')} selected={startDate === dateKey(addDays(new Date(), 1))} onPress={() => setStartDate(dateKey(addDays(new Date(), 1)))} />
        </Row>
      </Card>

      {/* Voice */}
      <SectionTitle icon="account-voice">{t('voiceRecord')}</SectionTitle>
      <Card style={{ gap: space.md }}>
        <T size={14} color={colors.muted}>
          {t('voiceRecordHint')}
        </T>
        <VoiceRecorder value={voiceUri} onChange={setVoiceUri} />
        <Btn
          label={t('testVoice')}
          icon="robot-outline"
          variant="ghost"
          size="sm"
          onPress={() => speak(reminderSentence([preview], lang, settings.patientName), lang, settings.speechRate)}
        />
      </Card>

      <Field label={`${t('note')} (${t('optional')})`} value={note} onChangeText={setNote} placeholder={t('notePlaceholder')} multiline />

      {/* Live preview */}
      <Card tone="soft" style={{ gap: space.sm }}>
        <Row>
          <PillAvatar med={preview} size={56} />
          <View style={{ flex: 1 }}>
            <T size={17} weight="extrabold" numberOfLines={1}>
              {name || '...'}
            </T>
            <T size={14} color={colors.primaryDark} style={{ marginTop: -4 }}>
              {sortTimes(times).join(' · ')}
            </T>
          </View>
        </Row>
        <T size={14} color={colors.muted}>
          {reminderSentence([preview], lang, settings.patientName)}
        </T>
      </Card>

      <TimePickerModal
        visible={picker.visible}
        initial={picker.index != null ? times[picker.index] : '08:00'}
        onClose={() => setPicker({ visible: false, index: null })}
        onPick={(time) => {
          setTimes((ts) => {
            const copy = [...ts];
            if (picker.index != null) copy[picker.index] = time;
            else copy.push(time);
            return sortTimes(copy);
          });
          setPicker({ visible: false, index: null });
        }}
      />
    </Screen>
  );
}
