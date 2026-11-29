import React from 'react';
import { Pressable, View } from 'react-native';

import { useI18n } from '../i18n';
import { LANGUAGE_NAMES } from '../i18n/strings';
import { useStore } from '../store/useStore';
import { colors, radius, space } from '../theme';
import { Icon, T, tap } from './ui';

export function LanguagePicker() {
  const { dir } = useI18n();
  const lang = useStore((s) => s.settings.lang);
  const update = useStore((s) => s.updateSettings);
  return (
    <View style={{ flexDirection: dir.row, flexWrap: 'wrap', gap: space.sm }}>
      {LANGUAGE_NAMES.map((l) => {
        const on = l.id === lang;
        return (
          <Pressable
            key={l.id}
            accessibilityRole="button"
            accessibilityLabel={l.label}
            onPress={() => {
              tap();
              update({ lang: l.id });
            }}
            style={({ pressed }) => ({
              width: '48%',
              minHeight: 72,
              borderRadius: radius.lg,
              backgroundColor: on ? colors.primary : colors.card,
              borderWidth: 2,
              borderColor: on ? colors.primary : colors.border,
              alignItems: 'center',
              justifyContent: 'center',
              transform: [{ scale: pressed ? 0.97 : 1 }],
            })}
          >
            {on ? (
              <View style={{ position: 'absolute', top: 8, right: 8 }}>
                <Icon name="check-circle" size={20} color={colors.white} />
              </View>
            ) : null}
            <T size={20} weight="extrabold" align="center" color={on ? colors.white : colors.text}>
              {l.label}
            </T>
            <T size={12} align="center" color={on ? 'rgba(255,255,255,0.85)' : colors.muted} style={{ marginTop: -6 }}>
              {l.sub}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
