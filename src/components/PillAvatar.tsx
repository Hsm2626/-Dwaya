import React from 'react';
import { Image, View } from 'react-native';

import { unitById } from '../data/units';
import { colors } from '../theme';
import type { Medication } from '../types';
import { Icon, type IconName } from './ui';

const isLight = (hex: string) => {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 160;
};

/** Photo of the box if there is one, otherwise a coloured circle with the medicine form. */
export function PillAvatar({ med, size = 60 }: { med: Pick<Medication, 'color' | 'photoUri' | 'unit'>; size?: number }) {
  if (med.photoUri) {
    return (
      <Image
        source={{ uri: med.photoUri }}
        style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: colors.primarySoft, borderWidth: 3, borderColor: med.color }}
      />
    );
  }
  const light = isLight(med.color);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: med.color,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: light ? 2 : 0,
        borderColor: colors.border,
      }}
    >
      <Icon name={unitById(med.unit).icon as IconName} size={size * 0.5} color={light ? colors.primaryDark : colors.white} />
    </View>
  );
}
