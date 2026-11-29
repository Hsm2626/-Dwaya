import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, View } from 'react-native';

import { useI18n } from '../i18n';
import type { RootStackParamList } from '../navigation';
import { useStore } from '../store/useStore';
import { colors, radius, shadow, space } from '../theme';
import { Icon, type IconName, T, tap } from './ui';

function BigEmergencyButton({ label, sub, icon, bg, onPress }: { label: string; sub: string; icon: IconName; bg: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        {
          flex: 1,
          minHeight: 96,
          borderRadius: radius.lg,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          paddingVertical: space.sm,
          paddingHorizontal: space.sm,
          transform: [{ scale: pressed ? 0.96 : 1 }],
        },
        shadow.raised,
      ]}
    >
      <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={28} color={colors.white} />
      </View>
      <T size={16} weight="extrabold" color={colors.white} align="center" numberOfLines={1}>
        {label}
      </T>
      <T size={13} color={colors.white} align="center" numberOfLines={1} style={{ marginTop: -6, opacity: 0.95 }}>
        {sub}
      </T>
    </Pressable>
  );
}

/** F2: the two emergency buttons, always visible on the home screen. */
export function EmergencyBar() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t, dir } = useI18n();
  const pharmacyName = useStore((s) => s.settings.pharmacyName);
  const ambulance = useStore((s) => s.settings.ambulanceNumber);
  return (
    <View style={{ flexDirection: dir.row, gap: space.md }}>
      <BigEmergencyButton label={t('callPharmacy')} sub={pharmacyName.trim() || t('myPharmacy')} icon="phone" bg={colors.pharmacy} onPress={() => nav.navigate('Emergency', { kind: 'pharmacy' })} />
      <BigEmergencyButton label={t('callAmbulance')} sub={ambulance} icon="ambulance" bg={colors.danger} onPress={() => nav.navigate('Emergency', { kind: 'ambulance' })} />
    </View>
  );
}
