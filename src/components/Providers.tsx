import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Animated, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '../i18n';
import { isUnlocked, useStore } from '../store/useStore';
import { colors, radius, shadow, space } from '../theme';
import { Icon, IconCircle, Row, T, tap } from './ui';

// ---------------------------------------------------------------- Toast
const ToastCtx = createContext<(msg: string, icon?: 'check' | 'info') => void>(() => {});
export const useToast = () => useContext(ToastCtx);

function ToastHost({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = useState<{ text: string; icon: 'check' | 'info' } | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();

  const show = useCallback(
    (text: string, icon: 'check' | 'info' = 'check') => {
      setMsg({ text, icon });
      if (timer.current) clearTimeout(timer.current);
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
      timer.current = setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }).start(() => setMsg(null));
      }, 2600);
    },
    [opacity],
  );

  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              alignSelf: 'center',
              bottom: insets.bottom + 110,
              maxWidth: '90%',
              backgroundColor: colors.text,
              borderRadius: radius.pill,
              paddingHorizontal: space.xl,
              paddingVertical: space.md,
              opacity,
            },
            shadow.raised,
          ]}
        >
          <Row gap={space.sm}>
            <Icon name={msg.icon === 'check' ? 'check-circle' : 'information'} size={22} color={colors.accent} />
            <T size={16} weight="semibold" color={colors.white}>
              {msg.text}
            </T>
          </Row>
        </Animated.View>
      ) : null}
    </ToastCtx.Provider>
  );
}

// ---------------------------------------------------------------- Pharmacist PIN
const PinCtx = createContext<(action: () => void) => void>((a) => a());
/** guard(fn): runs fn directly if unlocked, otherwise asks for the pharmacist PIN first. */
export const usePinGuard = () => useContext(PinCtx);

function PinHost({ children }: { children: React.ReactNode }) {
  const { t, rtl } = useI18n();
  const pin = useStore((s) => s.settings.pin);
  const unlock = useStore((s) => s.unlock);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);
  const shake = useRef(new Animated.Value(0)).current;

  const guard = useCallback((action: () => void) => {
    if (isUnlocked()) action();
    else {
      setCode('');
      setError(false);
      setPending(() => action);
    }
  }, []);

  const press = (d: string) => {
    tap();
    if (d === 'del') {
      setCode((c) => c.slice(0, -1));
      return;
    }
    const next = (code + d).slice(0, 4);
    setCode(next);
    setError(false);
    if (next.length === 4) {
      if (next === pin) {
        unlock(5);
        const a = pending;
        setPending(null);
        setTimeout(() => a?.(), 50);
      } else {
        setError(true);
        Animated.sequence([
          Animated.timing(shake, { toValue: 12, duration: 50, useNativeDriver: true }),
          Animated.timing(shake, { toValue: -12, duration: 50, useNativeDriver: true }),
          Animated.timing(shake, { toValue: 8, duration: 50, useNativeDriver: true }),
          Animated.timing(shake, { toValue: 0, duration: 50, useNativeDriver: true }),
        ]).start();
        setTimeout(() => setCode(''), 400);
      }
    }
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'close', '0', 'del'];

  return (
    <PinCtx.Provider value={guard}>
      {children}
      <Modal visible={!!pending} transparent animationType="fade" onRequestClose={() => setPending(null)}>
        <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: space.xl }}>
          <View style={{ backgroundColor: colors.bg, borderRadius: radius.xl, padding: space.xl, gap: space.lg, alignItems: 'center' }}>
            <IconCircle name="shield-lock" bg={colors.primarySoft} color={colors.primary} size={64} />
            <T size={20} weight="extrabold" align="center">
              {t('enterPin')}
            </T>
            <T size={14} color={colors.muted} align="center" style={{ marginTop: -12 }}>
              {t('pharmacistOnly')}
            </T>
            <Animated.View style={{ flexDirection: 'row', gap: space.md, transform: [{ translateX: shake }] }}>
              {[0, 1, 2, 3].map((i) => (
                <View
                  key={i}
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 10,
                    backgroundColor: i < code.length ? (error ? colors.danger : colors.primary) : 'transparent',
                    borderWidth: 2,
                    borderColor: error ? colors.danger : colors.primary,
                  }}
                />
              ))}
            </Animated.View>
            {error ? (
              <T size={15} weight="bold" color={colors.danger}>
                {t('wrongPin')}
              </T>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: 3 * 76 + 2 * 12, gap: 12, justifyContent: 'center' }}>
              {keys.map((k) => (
                <Pressable
                  key={k}
                  onPress={() => (k === 'close' ? setPending(null) : press(k))}
                  accessibilityLabel={k === 'close' ? t('cancel') : k === 'del' ? t('delete') : k}
                  style={({ pressed }) => ({
                    width: 76,
                    height: 64,
                    borderRadius: radius.md,
                    backgroundColor: k === 'close' || k === 'del' ? 'transparent' : pressed ? colors.primaryTint : colors.card,
                    alignItems: 'center',
                    justifyContent: 'center',
                    ...(k === 'close' || k === 'del' ? {} : shadow.card),
                  })}
                >
                  {k === 'close' ? (
                    <Icon name="close" size={28} color={colors.muted} />
                  ) : k === 'del' ? (
                    <Icon name={rtl ? 'backspace-reverse-outline' : 'backspace-outline'} size={28} color={colors.muted} />
                  ) : (
                    <T size={26} weight="bold" align="center">
                      {k}
                    </T>
                  )}
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </Modal>
    </PinCtx.Provider>
  );
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ToastHost>
      <PinHost>{children}</PinHost>
    </ToastHost>
  );
}
