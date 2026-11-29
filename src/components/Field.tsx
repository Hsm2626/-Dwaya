import React from 'react';
import { TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { useI18n } from '../i18n';
import { colors, fonts, radius, space } from '../theme';
import { T } from './ui';

interface Props {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  hint?: string;
  keyboardType?: KeyboardTypeOptions;
  secure?: boolean;
  multiline?: boolean;
  /** force the input direction regardless of the app language (phone numbers, keys) */
  forceLtr?: boolean;
  forceRtl?: boolean;
  maxLength?: number;
}

export function Field({ label, value, onChangeText, placeholder, hint, keyboardType, secure, multiline, forceLtr, forceRtl, maxLength }: Props) {
  const { dir, rtl } = useI18n();
  const inputRtl = forceLtr ? false : forceRtl ? true : rtl;
  const same = inputRtl === rtl;
  return (
    <View style={{ gap: 4 }}>
      <T size={15} weight="semibold" color={colors.muted}>
        {label}
      </T>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        keyboardType={keyboardType}
        secureTextEntry={secure}
        multiline={multiline}
        maxLength={maxLength}
        autoCapitalize="none"
        autoCorrect={false}
        style={{
          minHeight: multiline ? 90 : 56,
          backgroundColor: colors.card,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor: colors.border,
          paddingHorizontal: space.md,
          paddingVertical: space.sm,
          fontFamily: fonts.semibold,
          fontSize: 18,
          color: colors.text,
          textAlign: same ? dir.textStart : dir.textEnd,
          writingDirection: inputRtl ? 'rtl' : 'ltr',
          textAlignVertical: multiline ? 'top' : 'center',
        }}
      />
      {hint ? (
        <T size={13} color={colors.muted}>
          {hint}
        </T>
      ) : null}
    </View>
  );
}
