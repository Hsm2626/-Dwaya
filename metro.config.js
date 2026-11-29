// Metro (the bundler) settings. The only change from Expo's default: SQLite's WebAssembly file,
// needed only for the web preview of the app (expo-sqlite on web).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm');
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  // SQLite on the web uses SharedArrayBuffer, which browsers only allow on cross-origin-isolated pages.
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  middleware(req, res, next);
};

module.exports = config;
