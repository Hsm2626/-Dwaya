import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { translate } from '../i18n/translate';
import { useStore } from '../store/useStore';

interface State {
  error: Error | null;
}

/**
 * If a screen throws while drawing, show the error instead of closing the app, with a button to try
 * again. Plain React Native components only, so it still works if the rest of the UI is broken.
 */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.warn('screen error', error);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const lang = useStore.getState().settings.lang;
    return (
      <View style={{ flex: 1, backgroundColor: '#FFFFFF', padding: 24, paddingTop: 64, gap: 16 }}>
        <Text style={{ fontSize: 24, fontWeight: '800', color: '#0F172A' }}>{translate(lang, 'crashScreenTitle')}</Text>
        <ScrollView style={{ maxHeight: 320, backgroundColor: '#F1F5F9', borderRadius: 12, padding: 12 }}>
          <Text selectable style={{ fontSize: 13, color: '#334155' }}>
            {`${error.name}: ${error.message}\n\n${(error.stack ?? '').split('\n').slice(0, 10).join('\n')}`}
          </Text>
        </ScrollView>
        <Pressable onPress={() => this.setState({ error: null })} style={{ backgroundColor: '#0F766E', borderRadius: 14, padding: 16, alignItems: 'center' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700' }}>{translate(lang, 'crashScreenRetry')}</Text>
        </Pressable>
      </View>
    );
  }
}
