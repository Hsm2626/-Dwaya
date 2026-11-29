import { Alert, Platform } from 'react-native';

/** Yes/No question that also works in the web preview. */
export function confirmAsk(message: string, yes: string, no: string, onYes: () => void, destructive = true) {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-alert
    if (typeof window !== 'undefined' && window.confirm(message)) onYes();
    return;
  }
  Alert.alert('', message, [
    { text: no, style: 'cancel' },
    { text: yes, style: destructive ? 'destructive' : 'default', onPress: onYes },
  ]);
}
