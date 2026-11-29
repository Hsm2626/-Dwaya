import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder } from 'expo-audio';
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { useI18n } from '../i18n';
import { playOnce, setRecordingMode, stopAudio } from '../lib/audio';
import { deleteFile, persistFile } from '../lib/files';
import { colors, radius, space } from '../theme';
import { useToast } from './Providers';
import { Btn, Icon, Row, T } from './ui';

const MAX_SECONDS = 30;

/** Lets a relative or the pharmacist record the reminder in their own voice (best Darija there is). */
export function VoiceRecorder({ value, onChange }: { value?: string; onChange: (uri?: string) => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      stopAudio();
    },
    [],
  );

  const stop = async () => {
    if (timer.current) clearInterval(timer.current);
    setRecording(false);
    try {
      await recorder.stop();
    } catch {}
    await setRecordingMode(false);
    if (recorder.uri) {
      const saved = await persistFile(recorder.uri, 'voice', 'm4a');
      if (value && value !== saved) deleteFile(value);
      onChange(saved);
    }
  };

  const start = async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      toast(t('micDenied'), 'info');
      return;
    }
    try {
      await setRecordingMode(true);
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
      setSeconds(0);
      timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch (e) {
      toast(String((e as Error)?.message ?? e), 'info');
    }
  };

  useEffect(() => {
    if (recording && seconds >= MAX_SECONDS) stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording, seconds]);

  const play = async () => {
    if (!value) return;
    if (playing) {
      stopAudio();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    await playOnce(value, 60_000);
    setPlaying(false);
  };

  return (
    <View style={{ gap: space.sm }}>
      {recording ? (
        <View style={{ backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: space.md, gap: space.sm }}>
          <Row>
            <Icon name="record-circle" size={26} color={colors.danger} />
            <T size={17} weight="bold" color={colors.dangerDark}>
              {`${t('recording')} 0:${String(seconds).padStart(2, '0')}`}
            </T>
          </Row>
          <Btn label={t('stopRecording')} icon="stop" variant="danger" onPress={stop} />
        </View>
      ) : value ? (
        <Row>
          <View style={{ flex: 1 }}>
            <Btn label={playing ? t('stop') : t('playRecording')} icon={playing ? 'stop' : 'play'} variant="soft" onPress={play} />
          </View>
          <Btn label="" icon="microphone" variant="outline" full={false} onPress={start} />
          <Btn
            label=""
            icon="trash-can-outline"
            variant="outline"
            full={false}
            onPress={() => {
              deleteFile(value);
              onChange(undefined);
            }}
          />
        </Row>
      ) : (
        <Btn label={t('startRecording')} icon="microphone" variant="soft" onPress={start} />
      )}
    </View>
  );
}
