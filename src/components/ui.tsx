import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { useI18n } from '../i18n';
import { colors, fonts, radius, shadow, space, type FontWeight } from '../theme';

export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

// ---------------------------------------------------------------- Text
interface TProps {
  children: React.ReactNode;
  size?: number;
  weight?: FontWeight;
  color?: string;
  align?: 'start' | 'center' | 'end';
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  selectable?: boolean;
}

export function T({ children, size = 17, weight = 'regular', color = colors.text, align = 'start', style, numberOfLines, selectable }: TProps) {
  const { dir } = useI18n();
  const textAlign = align === 'start' ? dir.textStart : align === 'end' ? dir.textEnd : 'center';
  return (
    <Text
      numberOfLines={numberOfLines}
      selectable={selectable}
      style={[
        { fontFamily: fonts[weight], fontSize: size, lineHeight: Math.round(size * 1.6), color, textAlign, writingDirection: dir.writingDirection },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

// ---------------------------------------------------------------- Icon
export function Icon({ name, size = 24, color = colors.text, style }: { name: IconName; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  return <MaterialCommunityIcons name={name} size={size} color={color} style={style} />;
}

export function IconCircle({ name, bg, color, size = 52, iconSize }: { name: IconName; bg: string; color: string; size?: number; iconSize?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={iconSize ?? Math.round(size * 0.52)} color={color} />
    </View>
  );
}

// ---------------------------------------------------------------- Button
type Variant = 'primary' | 'pharmacy' | 'danger' | 'soft' | 'outline' | 'ghost' | 'ghostLight' | 'white' | 'accent';

const VARIANTS: Record<Variant, { bg: string; fg: string; border?: string }> = {
  primary: { bg: colors.primary, fg: colors.white },
  pharmacy: { bg: colors.pharmacy, fg: colors.white },
  danger: { bg: colors.danger, fg: colors.white },
  accent: { bg: colors.accent, fg: '#3B2410' },
  soft: { bg: colors.primarySoft, fg: colors.primaryDark },
  outline: { bg: 'transparent', fg: colors.primaryDark, border: colors.primaryTint },
  ghost: { bg: 'transparent', fg: colors.muted },
  ghostLight: { bg: 'transparent', fg: 'rgba(255,255,255,0.88)' },
  white: { bg: colors.white, fg: colors.primaryDark },
};

interface BtnProps {
  label: string;
  onPress?: () => void;
  icon?: IconName;
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  sub?: string;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  full?: boolean;
}

export function Btn({ label, onPress, icon, variant = 'primary', size = 'md', sub, disabled, loading, style, full = true }: BtnProps) {
  const { dir } = useI18n();
  const v = VARIANTS[variant];
  const h = { sm: 44, md: 56, lg: 66, xl: 84 }[size];
  const fs = { sm: 15, md: 18, lg: 20, xl: 23 }[size];
  const is = { sm: 20, md: 24, lg: 28, xl: 34 }[size];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        {
          minHeight: h,
          borderRadius: size === 'sm' ? radius.md : radius.lg,
          backgroundColor: v.bg,
          borderWidth: v.border ? 2 : 0,
          borderColor: v.border,
          paddingHorizontal: size === 'sm' ? space.md : space.lg,
          paddingVertical: space.sm,
          flexDirection: dir.row,
          alignItems: 'center',
          justifyContent: 'center',
          gap: space.sm,
          opacity: disabled ? 0.45 : 1,
          alignSelf: full ? 'stretch' : 'auto',
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        variant !== 'ghost' && variant !== 'ghostLight' && variant !== 'outline' && size !== 'sm' ? shadow.card : null,
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={v.fg} /> : icon ? <Icon name={icon} size={is} color={v.fg} /> : null}
      <View style={{ flexShrink: 1, alignItems: 'center' }}>
        <T size={fs} weight="bold" color={v.fg} align="center">
          {label}
        </T>
        {sub ? (
          <T size={fs - 4} color={v.fg} align="center" style={{ opacity: 0.9, marginTop: -4 }}>
            {sub}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------- Card
export function Card({ children, style, onPress, tone }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; tone?: 'plain' | 'soft' | 'accent' | 'danger' | 'warning' | 'success' }) {
  const bg = {
    plain: colors.card,
    soft: colors.primarySoft,
    accent: colors.accentSoft,
    danger: colors.dangerSoft,
    warning: colors.warningSoft,
    success: colors.successSoft,
  }[tone ?? 'plain'];
  const base: ViewStyle = { backgroundColor: bg, borderRadius: radius.lg, padding: space.lg, ...(tone && tone !== 'plain' ? {} : shadow.card) };
  if (onPress)
    return (
      <Pressable
        onPress={() => {
          tap();
          onPress();
        }}
        style={({ pressed }) => [base, { transform: [{ scale: pressed ? 0.985 : 1 }] }, style]}
      >
        {children}
      </Pressable>
    );
  return <View style={[base, style]}>{children}</View>;
}

// ---------------------------------------------------------------- Row helper
export function Row({ children, style, gap = space.md, align = 'center' }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number; align?: ViewStyle['alignItems'] }) {
  const { dir } = useI18n();
  return <View style={[{ flexDirection: dir.row, alignItems: align, gap }, style]}>{children}</View>;
}

// ---------------------------------------------------------------- Chip
export function Chip({ label, selected, onPress, icon, color }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName; color?: string }) {
  const { dir } = useI18n();
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => ({
        flexDirection: dir.row,
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        minHeight: 44,
        borderRadius: radius.pill,
        backgroundColor: selected ? colors.primary : colors.card,
        borderWidth: 1.5,
        borderColor: selected ? colors.primary : colors.border,
        transform: [{ scale: pressed ? 0.96 : 1 }],
      })}
    >
      {color ? <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: color, borderWidth: 1, borderColor: '#0002' }} /> : null}
      {icon ? <Icon name={icon} size={18} color={selected ? colors.white : colors.primaryDark} /> : null}
      <T size={15} weight="semibold" color={selected ? colors.white : colors.text}>
        {label}
      </T>
    </Pressable>
  );
}

export function ChipWrap({ children }: { children: React.ReactNode }) {
  const { dir } = useI18n();
  return <View style={{ flexDirection: dir.row, flexWrap: 'wrap', gap: space.sm }}>{children}</View>;
}

// ---------------------------------------------------------------- Banner
export function Banner({ icon, text, tone = 'warning', action, onAction }: { icon: IconName; text: string; tone?: 'warning' | 'danger' | 'info' | 'success'; action?: string; onAction?: () => void }) {
  const c = {
    warning: { bg: colors.warningSoft, fg: '#8A4B05', ic: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.dangerDark, ic: colors.danger },
    info: { bg: colors.primarySoft, fg: colors.primaryDark, ic: colors.primary },
    success: { bg: colors.successSoft, fg: '#14532D', ic: colors.success },
  }[tone];
  return (
    <View style={{ backgroundColor: c.bg, borderRadius: radius.md, padding: space.md, gap: space.sm }}>
      <Row align="flex-start">
        <Icon name={icon} size={24} color={c.ic} />
        <View style={{ flex: 1 }}>
          <T size={15} weight="semibold" color={c.fg}>
            {text}
          </T>
        </View>
      </Row>
      {action ? <Btn label={action} size="sm" variant="white" onPress={onAction} /> : null}
    </View>
  );
}

// ---------------------------------------------------------------- Section title
export function SectionTitle({ children, icon }: { children: React.ReactNode; icon?: IconName }) {
  return (
    <Row gap={space.sm} style={{ marginTop: space.lg, marginBottom: space.sm }}>
      {icon ? <Icon name={icon} size={20} color={colors.primary} /> : null}
      <T size={16} weight="bold" color={colors.primaryDark}>
        {children}
      </T>
    </Row>
  );
}

// ---------------------------------------------------------------- Stepper
export function Stepper({ value, onChange, step = 1, min = 0, max = 99, format, compact }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; format?: (v: number) => string; compact?: boolean }) {
  const b = compact ? 46 : 54;
  const { dir } = useI18n();
  const btn = (icon: IconName, delta: number) => (
    <Pressable
      onPress={() => {
        tap();
        const next = Math.round((value + delta) * 100) / 100;
        if (next >= min && next <= max) onChange(next);
      }}
      style={({ pressed }) => ({
        width: b,
        height: b,
        borderRadius: b / 2,
        backgroundColor: pressed ? colors.primaryTint : colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
      })}
    >
      <Icon name={icon} size={28} color={colors.primaryDark} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: dir.ltrRow, alignItems: 'center', gap: compact ? space.sm : space.md }}>
      {btn('minus', -step)}
      <View style={{ minWidth: compact ? 50 : 70, alignItems: 'center' }}>
        <T size={26} weight="extrabold" align="center">
          {format ? format(value) : String(value)}
        </T>
      </View>
      {btn('plus', step)}
    </View>
  );
}

// ---------------------------------------------------------------- Bullet list
export function BulletList({ items, icon = 'circle-small', color = colors.text }: { items: string[]; icon?: IconName; color?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {items.map((it, i) => (
        <Row key={i} align="flex-start" gap={6}>
          <Icon name={icon} size={22} color={color} style={{ marginTop: 3 }} />
          <View style={{ flex: 1 }}>
            <T size={16}>{it}</T>
          </View>
        </Row>
      ))}
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.border, marginVertical: space.md }} />;
}
