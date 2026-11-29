import { useFocusEffect } from '@react-navigation/native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, View } from 'react-native';

import { InfoSheet } from '../components/InfoSheet';
import { usePinGuard, useToast } from '../components/Providers';
import { Header, Screen } from '../components/Screen';
import { Banner, Btn, Card, Icon, Row, T, tap } from '../components/ui';
import { exampleInfo } from '../data/examples';
import { findAllergyMatches } from '../data/allergies';
import { useI18n } from '../i18n';
import { analyzeLeaflet, NOT_MEDICINE, type ScanImage } from '../lib/ai';
import { persistFile } from '../lib/files';
import { getAiKey } from '../lib/secret';
import { speak, stopSpeaking } from '../lib/speech';
import type { ScreenProps } from '../navigation';
import { useStore } from '../store/useStore';
import { colors, radius, space } from '../theme';
import type { MedInfo } from '../types';

interface Page extends ScanImage {
  uri: string;
}

const MAX_PAGES = 4;
const MAX_WIDTH = 1600;

async function prepare(asset: ImagePicker.ImagePickerAsset): Promise<Page> {
  const ctx = ImageManipulator.manipulate(asset.uri);
  if ((asset.width ?? 0) > MAX_WIDTH) ctx.resize({ width: MAX_WIDTH });
  const ref = await ctx.renderAsync();
  const out = await ref.saveAsync({ compress: 0.72, format: SaveFormat.JPEG, base64: true });
  return { uri: out.uri, base64: out.base64 ?? '', mime: 'image/jpeg' };
}

/** F1: photograph the leaflet (notice) or the box and get the essentials, read aloud. */
export default function ScanScreen({ navigation, route }: ScreenProps<'Scan'>) {
  const { t, lang } = useI18n();
  const settings = useStore((s) => s.settings);
  const forMed = useStore((s) => s.meds.find((m) => m.id === route.params?.forMedId));
  const upsertMed = useStore((s) => s.upsertMed);
  const guard = usePinGuard();
  const toast = useToast();

  const [key, setKey] = useState<string | null>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<MedInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState('');
  const [speaking, setSpeaking] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getAiKey().then(setKey);
      return () => stopSpeaking();
    }, []),
  );

  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!busy) return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [busy, spin]);

  const addFrom = async (source: 'camera' | 'library') => {
    setError(null);
    try {
      let res: ImagePicker.ImagePickerResult;
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setError(t('cameraDenied'));
          return;
        }
        res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
      } else {
        res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.9,
          allowsMultipleSelection: true,
          selectionLimit: MAX_PAGES - pages.length,
        });
      }
      if (res.canceled) return;
      const prepared = await Promise.all(res.assets.slice(0, MAX_PAGES - pages.length).map(prepare));
      setPages((p) => [...p, ...prepared].slice(0, MAX_PAGES));
    } catch (e) {
      setError(t('scanError'));
      setErrorDetail(String((e as Error)?.message ?? e));
    }
  };

  const analyze = async () => {
    if (!key || !pages.length) return;
    setBusy(true);
    setError(null);
    setErrorDetail('');
    try {
      const result = await analyzeLeaflet({
        images: pages.map(({ base64, mime }) => ({ base64, mime })),
        lang,
        apiKey: key,
        model: settings.aiModel,
        allergyIds: settings.allergies,
        otherAllergies: settings.otherAllergies,
      });
      setInfo(result);
    } catch (e) {
      if ((e as Error)?.name === NOT_MEDICINE) setError(t('notMedicine'));
      else {
        setError(t('scanError'));
        setErrorDetail(String((e as Error)?.message ?? e));
      }
    } finally {
      setBusy(false);
    }
  };

  const listen = async () => {
    if (!info) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    await speak(info.spokenSummary || `${info.purpose} ${info.howToTake}`, lang, settings.speechRate);
    setSpeaking(false);
  };

  const reset = () => {
    stopSpeaking();
    setInfo(null);
    setPages([]);
    setError(null);
  };

  const addToSchedule = () =>
    guard(async () => {
      if (!info) return;
      if (forMed) {
        upsertMed({ ...forMed, info, spokenName: forMed.spokenName || info.spokenName || '' });
        toast(t('saved'));
        navigation.goBack();
        return;
      }
      const photoUri = pages[0] ? await persistFile(pages[0].uri, 'box', 'jpg') : undefined;
      navigation.navigate('EditMed', { info, photoUri });
    });

  // ------------------------------------------------------------------ result
  if (info) {
    const hits = findAllergyMatches([info.name, ...info.activeIngredients], settings.allergies, settings.otherAllergies, lang);
    return (
      <Screen
        header={<Header title={info.name || t('scanTitle')} />}
        footer={
          <View style={{ gap: space.sm }}>
            <Btn label={forMed ? t('save') : t('addToSchedule')} icon={forMed ? 'content-save' : 'alarm-plus'} size="lg" onPress={addToSchedule} />
            <Btn label={t('scanAnother')} icon="camera-retake" variant="outline" size="sm" onPress={reset} />
          </View>
        }
      >
        <Btn label={speaking ? t('stop') : t('listen')} icon={speaking ? 'stop' : 'volume-high'} variant="accent" size="lg" onPress={listen} />
        <InfoSheet info={info} allergyHits={hits} />
      </Screen>
    );
  }

  // ------------------------------------------------------------------ capture
  return (
    <Screen
      header={<Header title={t('scanTitle')} />}
      footer={
        key && pages.length ? <Btn label={busy ? t('analyzing') : t('analyze')} icon="text-recognition" size="lg" loading={busy} onPress={analyze} /> : null
      }
    >
      <Card tone="accent" style={{ gap: space.sm }}>
        <Row align="flex-start">
          <Icon name="file-document-outline" size={34} color="#B4560F" />
          <View style={{ flex: 1 }}>
            <T size={16} weight="semibold">
              {t('scanIntro')}
            </T>
          </View>
        </Row>
        <T size={14} color={colors.muted}>
          {t('scanTips')}
        </T>
      </Card>

      {key === '' ? (
        <Card style={{ gap: space.md }}>
          <Row align="flex-start">
            <Icon name="key-variant" size={28} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <T size={15}>{t('scanNoKey')}</T>
            </View>
          </Row>
          <Btn label={t('goToSettings')} icon="cog" variant="soft" onPress={() => guard(() => navigation.navigate('Settings'))} />
          <Btn label={t('tryExample')} icon="eye" variant="outline" onPress={() => setInfo(exampleInfo(lang))} />
        </Card>
      ) : null}

      {busy ? (
        <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
          <Animated.View style={{ transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
            <Icon name="pill" size={56} color={colors.primary} />
          </Animated.View>
          <T size={17} weight="bold" align="center">
            {t('analyzing')}
          </T>
        </Card>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {pages.map((p, i) => (
              <View key={p.uri + i} style={{ width: '48%', aspectRatio: 0.8 }}>
                <Image source={{ uri: p.uri }} style={{ flex: 1, borderRadius: radius.md, backgroundColor: colors.primarySoft }} />
                <Pressable
                  accessibilityLabel={t('delete')}
                  onPress={() => {
                    tap();
                    setPages((ps) => ps.filter((_, j) => j !== i));
                  }}
                  style={{ position: 'absolute', top: 8, right: 8, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon name="close" size={22} color={colors.white} />
                </Pressable>
                <View style={{ position: 'absolute', bottom: 8, left: 8, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: radius.pill, paddingHorizontal: 10 }}>
                  <T size={13} weight="bold" color={colors.white}>
                    {String(i + 1)}
                  </T>
                </View>
              </View>
            ))}
          </View>

          {pages.length < MAX_PAGES ? (
            <Pressable
              onPress={() => {
                tap();
                addFrom('camera');
              }}
              style={({ pressed }) => ({
                borderWidth: 2.5,
                borderStyle: 'dashed',
                borderColor: colors.primary,
                borderRadius: radius.xl,
                backgroundColor: pressed ? colors.primarySoft : colors.card,
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: pages.length ? space.lg : 46,
                gap: space.sm,
              })}
            >
              <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="camera" size={44} color={colors.white} />
              </View>
              <T size={20} weight="extrabold" color={colors.primaryDark} align="center">
                {pages.length ? t('addPage') : t('takePhoto')}
              </T>
              {pages.length ? (
                <T size={14} color={colors.muted} align="center">
                  {t('pagesCount', { n: pages.length })}
                </T>
              ) : null}
            </Pressable>
          ) : null}
          {pages.length < MAX_PAGES ? <Btn label={t('fromGallery')} icon="image-multiple" variant="outline" onPress={() => addFrom('library')} /> : null}
        </>
      )}

      {error ? (
        <View style={{ gap: 4 }}>
          <Banner icon="alert-circle" tone="danger" text={error} />
          {errorDetail ? (
            <T size={12} color={colors.faint} selectable>
              {errorDetail}
            </T>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}
