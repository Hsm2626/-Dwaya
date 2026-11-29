// First: records any fatal start-up error so the next start can show it (src/lib/crashGuard.ts).
import './src/lib/crashGuard';
import { registerRootComponent } from 'expo';

// Background tasks must be defined before the app starts (also when Android wakes the app headless).
import './src/lib/backgroundTasks';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
