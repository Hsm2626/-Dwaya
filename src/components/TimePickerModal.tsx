import React, { useEffect, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { useI18n } from '../i18n';
import { hm, toTime } from '../lib/dates';
import { colors, radius, space } from '../theme';
import { Btn, Chip, ChipWrap, Row, Stepper, T } from './ui';

export const TIME_PRESETS = [
  { key: 'presetMorning', time: '08:00' },
  { key: 'presetLunch', time: '13:00' },
  { key: 'presetDinner', time: '20:00' },
  { key: 'presetBed', time: '22:00' },
] as const;

/** Big-button time picker: no tiny clock wheels. */
export function TimePickerModal({ visible, initial = '08:00', onClose, onPick }: { visible: boolean; initial?: string; onClose: () => void; onPick: (time: string) => void }) {
  const { t, dir } = useI18n();
  const [hour, setHour] = useState(hm(initial).hour);
  const [minute, setMinute] = useState(hm(initial).minute);

  useEffect(() => {
    if (visible) {
      setHour(hm(initial).hour);
      setMinute(hm(initial).minute);
    }
  }, [visible, initial]);

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' }}>
        <Pressable onPress={() => {}} style={{ backgroundColor: colors.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl, gap: space.lg }}>
          <T size={22} weight="extrabold" align="center">
            {t('chooseTime')}
          </T>
          <T size={56} weight="extrabold" align="center" color={colors.primaryDark} style={{ lineHeight: 72 }}>
            {`${pad(hour)}:${pad(minute)}`}
          </T>
          <View style={{ flexDirection: dir.ltrRow, justifyContent: 'space-around' }}>
            <View style={{ alignItems: 'center', gap: 4 }}>
              <T size={14} color={colors.muted}>
                {t('hour')}
              </T>
              <Stepper compact value={hour} onChange={(v) => setHour((v + 24) % 24)} min={-1} max={24} format={(v) => pad((v + 24) % 24)} />
            </View>
            <View style={{ alignItems: 'center', gap: 4 }}>
              <T size={14} color={colors.muted}>
                {t('minute')}
              </T>
              <Stepper compact value={minute} step={5} onChange={(v) => setMinute((v + 60) % 60)} min={-5} max={60} format={(v) => pad((v + 60) % 60)} />
            </View>
          </View>
          <ChipWrap>
            {TIME_PRESETS.map((p) => (
              <Chip
                key={p.time}
                label={`${t(p.key)} ${p.time}`}
                selected={toTime(hour, minute) === p.time}
                onPress={() => {
                  setHour(hm(p.time).hour);
                  setMinute(hm(p.time).minute);
                }}
              />
            ))}
          </ChipWrap>
          <Row>
            <View style={{ flex: 1 }}>
              <Btn label={t('cancel')} variant="outline" onPress={onClose} />
            </View>
            <View style={{ flex: 1 }}>
              <Btn label={t('done')} icon="check" onPress={() => onPick(toTime(hour, minute))} />
            </View>
          </Row>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
