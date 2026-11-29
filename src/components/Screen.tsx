import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useI18n } from '../i18n';
import { colors, radius, space } from '../theme';
import { Icon, type IconName, T, tap } from './ui';

export function Header({ title, onBack, right, subtitle }: { title: string; onBack?: () => void | false; right?: React.ReactNode; subtitle?: string }) {
  const nav = useNavigation();
  const { dir, rtl, t } = useI18n();
  const back = onBack === undefined ? () => nav.goBack() : onBack;
  return (
    <View style={{ flexDirection: dir.row, alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md }}>
      {back ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          onPress={() => {
            tap();
            back();
          }}
          hitSlop={10}
          style={({ pressed }) => ({
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: pressed ? colors.primaryTint : colors.card,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: colors.border,
          })}
        >
          <Icon name={rtl ? 'arrow-right' : 'arrow-left'} size={26} color={colors.primaryDark} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        <T size={22} weight="extrabold" numberOfLines={1}>
          {title}
        </T>
        {subtitle ? (
          <T size={14} color={colors.muted} numberOfLines={1} style={{ marginTop: -4 }}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function HeaderIcon({ icon, onPress, label }: { icon: IconName; onPress: () => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      hitSlop={10}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: pressed ? colors.primaryTint : colors.card,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border,
      })}
    >
      <Icon name={icon} size={24} color={colors.primaryDark} />
    </Pressable>
  );
}

interface ScreenProps {
  children: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  scroll?: boolean;
  bg?: string;
  contentStyle?: StyleProp<ViewStyle>;
}

export function Screen({ children, header, footer, scroll = true, bg = colors.bg, contentStyle }: ScreenProps) {
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[{ paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.md }, contentStyle]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1, paddingHorizontal: space.lg }, contentStyle]}>{children}</View>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: bg }} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {header}
        <View style={{ flex: 1 }}>{body}</View>
        {footer ? (
          <View style={{ paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.sm, backgroundColor: bg, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg }}>
            {footer}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
