import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useState } from 'react';
import { Image, View } from 'react-native';

import { InfoSheet } from '../components/InfoSheet';
import { PillAvatar } from '../components/PillAvatar';
import { usePinGuard, useToast } from '../components/Providers';
import { Header, HeaderIcon, Screen } from '../components/Screen';
import { Btn, Card, Icon, Row, T } from '../components/ui';
import { findAllergyMatches } from '../data/allergies';
import { getDb, serial } from '../db/connection';
import * as repo from '../db/repo';
import { useI18n } from '../i18n';
import { stopAudio, playOnce } from '../lib/audio';
import { fingerprintFromUri } from '../lib/boxImage';
import { confirmAsk } from '../lib/confirm';
import { deleteFile } from '../lib/files';
import { doseLine, infoSpeech, reminderSentence } from '../lib/reminderText';
import { speak, stopSpeaking } from '../lib/speech';
import type { ScreenProps } from '../navigation';
import { useStore } from '../store/useStore';
import { colors, radius, space } from '../theme';
import { durationLabel } from './MedsScreen';

export default function MedDetailScreen({ navigation, route }: ScreenProps<'MedDetail'>) {
  const { t, lang, dir, formatDate } = useI18n();
  const med = useStore((s) => s.meds.find((m) => m.id === route.params.id));
  const settings = useStore((s) => s.settings);
  const removeMed = useStore((s) => s.removeMed);
  const guard = usePinGuard();
  const [playing, setPlaying] = useState<'reminder' | 'info' | null>(null);
  const toast = useToast();
  const [boxPhotos, setBoxPhotos] = useState(0);
  const [addingPhoto, setAddingPhoto] = useState(false);

  const countPhotos = useCallback(() => {
    getDb()
      .then(repo.fingerprintCounts)
      .then((c) => setBoxPhotos(c[route.params.id] ?? 0))
      .catch(() => {});
  }, [route.params.id]);
  useFocusEffect(countPhotos);

  /** Another photo of the same box (other side, other light): stored as an extra fingerprint. */
  const addBoxPhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return toast(t('cameraDenied'), 'info');
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (res.canceled || !res.assets?.[0]) return;
    setAddingPhoto(true);
    try {
      const fp = await fingerprintFromUri(res.assets[0].uri);
      await serial(async () => repo.addExtraFingerprint(await getDb(), route.params.id, fp));
      toast(t('boxPhotoAdded'));
      countPhotos();
    } catch (e) {
      console.warn('extra photo', e);
    } finally {
      setAddingPhoto(false);
    }
  };

  useFocusEffect(
    useCallback(
      () => () => {
        stopSpeaking();
        stopAudio();
      },
      [],
    ),
  );

  if (!med) {
    return (
      <Screen header={<Header title="" />}>
        <T>-</T>
      </Screen>
    );
  }

  const hits = findAllergyMatches([med.name, ...(med.info?.activeIngredients ?? [])], settings.allergies, settings.otherAllergies, lang);

  const play = async (what: 'reminder' | 'info') => {
    if (playing) {
      stopSpeaking();
      stopAudio();
      setPlaying(null);
      return;
    }
    setPlaying(what);
    if (what === 'reminder' && med.voiceUri) await playOnce(med.voiceUri, 60_000);
    else await speak(what === 'reminder' ? reminderSentence([med], lang, settings.patientName) : infoSpeech(med, lang), lang, settings.speechRate);
    setPlaying(null);
  };

  const onDelete = () =>
    guard(() =>
      confirmAsk(t('deleteConfirm'), t('delete'), t('cancel'), () => {
        deleteFile(med.photoUri);
        deleteFile(med.voiceUri);
        removeMed(med.id);
        navigation.goBack();
      }),
    );

  return (
    <Screen
      header={
        <Header
          title={med.name}
          right={<HeaderIcon icon="pencil" label={t('edit')} onPress={() => guard(() => navigation.navigate('EditMed', { id: med.id }))} />}
        />
      }
    >
      <Card style={{ alignItems: 'center', gap: space.sm }}>
        {med.photoUri ? (
          <Image source={{ uri: med.photoUri }} style={{ width: '100%', height: 190, borderRadius: radius.md, backgroundColor: colors.primarySoft }} resizeMode="cover" />
        ) : (
          <PillAvatar med={med} size={96} />
        )}
        <T size={24} weight="extrabold" align="center">
          {med.name}
        </T>
        {med.spokenName && med.spokenName !== med.name ? (
          <T size={17} color={colors.muted} align="center" style={{ marginTop: -8 }}>
            {med.spokenName}
          </T>
        ) : null}
        <T size={18} weight="bold" color={colors.primaryDark} align="center">
          {doseLine(med, lang)}
        </T>
        <Row gap={space.sm} style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
          {med.times.map((time) => (
            <View key={time} style={{ backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 2 }}>
              <T size={17} weight="extrabold" color={colors.white}>
                {time}
              </T>
            </View>
          ))}
        </Row>
        <Row gap={4}>
          <Icon name="calendar-range" size={18} color={colors.muted} />
          <T size={14} color={colors.muted}>
            {durationLabel(med, t, formatDate)}
          </T>
        </Row>
        {med.note ? (
          <View style={{ backgroundColor: colors.accentSoft, borderRadius: radius.md, padding: space.sm, alignSelf: 'stretch' }}>
            <T size={15}>{`${t('note')}: ${med.note}`}</T>
          </View>
        ) : null}
      </Card>

      <View style={{ flexDirection: dir.row, gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Btn label={t('hearReminder')} icon={playing === 'reminder' ? 'stop' : med.voiceUri ? 'account-voice' : 'volume-high'} onPress={() => play('reminder')} />
        </View>
        {med.info ? (
          <View style={{ flex: 1 }}>
            <Btn label={t('readInfo')} icon={playing === 'info' ? 'stop' : 'volume-high'} variant="accent" onPress={() => play('info')} />
          </View>
        ) : null}
      </View>

      <T size={19} weight="extrabold" style={{ marginTop: space.sm }}>
        {t('infoSheet')}
      </T>
      {med.info ? (
        <InfoSheet info={med.info} allergyHits={hits} />
      ) : (
        <Card tone="soft" style={{ gap: space.md, alignItems: 'center' }}>
          <Icon name="file-search-outline" size={40} color={colors.primary} />
          <T size={16} align="center">
            {t('noInfo')}
          </T>
          <Btn label={t('scanLeaflet')} icon="camera" onPress={() => navigation.navigate('Scan', { forMedId: med.id })} />
        </Card>
      )}

      {/* "Show me the box": more reference photos make recognition more reliable */}
      <Card style={{ gap: space.sm }}>
        <Row gap={space.sm}>
          <Icon name="camera-iris" size={26} color={colors.pharmacy} />
          <T size={17} weight="extrabold" style={{ flex: 1 }}>
            {t('boxCheck')}
          </T>
          {med.photoUri ? (
            <T size={14} weight="bold" color={colors.muted}>
              {t('boxPhotos', { n: boxPhotos })}
            </T>
          ) : null}
        </Row>
        <T size={14} color={colors.muted}>
          {med.photoUri ? t('boxAddPhotoHint') : t('boxNeedsPhoto')}
        </T>
        {med.photoUri ? <Btn label={t('boxAddPhoto')} icon="camera-plus" variant="soft" size="md" loading={addingPhoto} onPress={() => guard(addBoxPhoto)} /> : null}
      </Card>

      <Btn label={t('delete')} icon="trash-can-outline" variant="ghost" size="sm" onPress={onDelete} style={{ marginTop: space.lg }} />
    </Screen>
  );
}
