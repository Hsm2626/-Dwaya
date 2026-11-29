# Build and install

## 1. Run the app on your phone with Expo Go (Windows)

1. Install Node.js 22 (LTS) or newer from https://nodejs.org (keep the default options).
2. Open **PowerShell** and allow npm scripts once:
   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
   ```
   Answer `Y`.
3. Go to the project folder (PowerShell opens in `C:\Windows\System32` by default, so always `cd` first):
   ```powershell
   cd "$HOME\Documents\GitHub\dwaya"
   ```
4. Install the dependencies (first time only, takes a few minutes):
   ```powershell
   npm install
   ```
5. Start the development server:
   ```powershell
   npx expo start --tunnel
   ```
   If it asks you to log in, run `npx expo login` with your Expo account, then start again.
6. On the Android phone, install **Expo Go** from the Play Store, open it and scan the QR code shown in PowerShell.

The laptop must stay on while you use the app this way. To stop the server, press `Ctrl + C`.

## 2. Build an installable Android app (APK)

The APK is built on Expo's servers, so you do not need Android Studio.

```powershell
npm install -g eas-cli
eas login
npm run build:apk
```

`build:apk` runs `eas build -p android --profile preview`. The `preview` profile in `eas.json` produces an `.apk` for direct install. When the build finishes (about 10 to 20 minutes), open the link or scan the QR code on the phone, download the APK and install it (allow "install unknown apps" when asked).

What happens during the build:

1. Metro bundles all modules into one JavaScript bundle. (The TypeScript check is not part of the EAS build: run `npx tsc --noEmit` before building; GitHub Actions also runs it on every push.)
2. Hermes compiles the bundle to bytecode, so the app starts faster.
3. Expo generates the native Android project from `app.json` (package name `ma.dwaya.patient`, permissions, icons, the ringtone).
4. Gradle compiles it on EAS servers and signs it with a keystore that EAS creates and keeps for us.

The build also compiles our own Android module `modules/dwaya-sms` (Kotlin), which sends the family SMS. Expo links it automatically because it sits in the `modules/` folder. If EAS asks to create or link a project the first time you build from this folder, choose your existing `dwaya` project.

After installing the APK: open Settings in the app, fill in the Family section and accept the SMS permission when Android asks.

For Google Play, the `production` profile builds an `.aab` instead. Note that Google Play restricts the SMS permission; a store version would send the family alert through a server instead.

How we share the app: the pharmacist receives the APK directly (WhatsApp, or a link to the GitHub Release) and installs it on the patient's phone. Keep the same signing key for every version (EAS keeps it), or Android refuses the update. From 2027, Google requires apps installed outside the Play Store to come from a verified developer, so register the package name `ma.dwaya.patient` in the Android Developer Console before then ($25 once).

Do not commit APK files to Git. To share one, attach it to a GitHub Release (see the publishing guide).

### If the installed app closes as soon as it opens

Expo Go has its own copy of every native library, so an app can work in Expo Go and still close as an APK. Check, in this order:

1. `npx expo-doctor` must pass all checks, and `npx expo install --check` must say the dependencies are up to date. A missing peer dependency (for example `expo-asset`, needed by `expo-audio`) can close a release build at start-up.
2. Open the app a second time. If the first start crashed, the app starts in safe mode (a yellow banner in Settings): the box-photo backfill and the family check are skipped, and an alert shows the error text. Take a screenshot of it.
3. If it still closes before any screen appears, the crash is in native code. Read the phone's log with `adb` (it comes with scrcpy, or with Android's platform tools), phone connected with USB debugging on:

```powershell
adb logcat -c
# open the app on the phone and wait until it closes
adb logcat -d -b crash > crash.txt
adb logcat -d | findstr /i "AndroidRuntime ReactNativeJS FATAL dwaya" > crash-js.txt
```

What we found this way: `NoSuchMethodException: androidx.work.impl.WorkDatabase_Impl.<init>`. Expo SDK 58 turns on R8 (Android's code shrinker) for release builds, and R8 removed a constructor that WorkManager (used by `expo-background-task`) only calls by reflection. Expo Go never shrinks code, so it worked there. The fix is in `app.json` under `expo-build-properties`: shrinking off, plus keep rules in case it is turned back on.

`crash.txt` holds the Java or Kotlin stack trace; `crash-js.txt` holds JavaScript errors. The first lines that name a package (`expo.modules...`, `com.facebook.react...`) usually point to the library at fault.

## 3. iPhone

- **Expo Go (free):** install Expo Go from the App Store, run `npx expo start --tunnel` on the laptop, and scan the QR code with the iPhone camera. On iPhone the family alert opens the SMS app with the message ready (iOS does not let apps send SMS by themselves).
- **Installable app:** needs a paid Apple Developer account (99 USD a year). Register the iPhone with `npm run register:iphone`, then run `npm run build:ios`. On iOS 16 or later, turn on Developer Mode in Settings > Privacy & Security after installing.

iPhones keep at most 64 pending notifications per app. The app schedules the 58 soonest and refills the list each time it is opened.

## 4. The AI key for the leaflet scan

In the app: Settings > API key. Paste a Gemini key (starts with `AIza` or `AQ.`) or a Claude key (starts with `sk-ant-`). The key is saved in the phone's secure storage. Never put a key in the code or in Git.

## 5. Checks before every commit

```powershell
npx tsc --noEmit
npm test
```

GitHub Actions runs the same two commands on every push (`.github/workflows/ci.yml`). A green check next to the commit on GitHub means both passed.
