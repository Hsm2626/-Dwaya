# Testing

```bash
npm test
```

runs 76 automated tests in a few seconds. `npx tsc --noEmit` type-checks every file, tests included, in strict mode. GitHub Actions runs both on every push (`.github/workflows/ci.yml`). The tests need Node.js 22 or newer.

## What is tested

| File | What it checks | Tests |
|---|---|---|
| `tests/database.test.ts` | The SQLite schema: 13 tables and version; constraints refusing impossible values; rollback of a failed save; UPSERT keeping history; cascades; settings round trip; import of the old JSON data; the 30-day SQL report (per medicine, per time of day, ignoring doses before a treatment was added); the missed-dose query and the one-SMS-per-dose rule | 15 |
| `tests/box-check.test.ts` | "Show me the box": 5 boxes in 8 kinds of photo; 200 random photos (95% recognised, 0 wrong); 60 photos of an unknown box (none accepted); rotation; light correction; decision rules; several photos per medicine; base64 decoding | 7 |
| `tests/family-alert.test.ts` | The family SMS end to end: sent once after the delay, not before; nothing for a confirmed dose; retry after a failed send; fallback to the SMS app; switched off; the message in 4 languages | 6 |
| `tests/dose-text.test.ts` | Dose wording in Darija, Arabic, French and English (one, two, three or more, halves), the spoken reminder sentence, French names spelled in Arabic letters | 16 |
| `tests/dates.test.ts` | Treatment end dates, which doses are due, missed (after 3 hours) or done, the next dose, pharmacy opening hours across midnight | 11 |
| `tests/allergies.test.ts` | Allergy matching on medicine names and ingredients, including false alarms we fixed | 6 |
| `tests/scheduler.android.test.ts` | One daily alarm for a long-term medicine, one alarm per remaining dose for short courses | 2 |
| `tests/scheduler.ios.test.ts` | At most 64 pending notifications on iPhone, soonest first | 2 |
| `tests/ai-scan.test.ts` | Key-to-provider detection, fallback to the next model on a 503 error, rejection of photos that are not leaflets, unsafe values from the model dropped | 4 |
| `tests/crash-guard.test.ts` | Crash recovery: a start that never finished puts the next start in safe mode; a crash during the box-photo backfill switches the backfill off for good; a fatal error is saved before the app closes and shown on the next start | 5 |
| `tests/store-init.test.ts` | The upgrade from the previous version: old data imported into SQLite at start-up, the old key removed, later changes written to the database | 2 |

## How it works

The logic lives in `src/lib`, `src/db` and `src/data` and does not need a screen. Some of it imports React Native or Expo modules that only exist on a phone, so `tests/run.mjs`:

1. bundles each test file with esbuild,
2. replaces those modules with small stand-ins from `tests/stubs/`,
3. runs the bundle in Node and prints `ok` or `FAIL` for each test.

The important stand-ins:

- **`expo-sqlite` → Node's built-in SQLite** (`tests/stubs/expo-sqlite.js`). The database tests run the app's real schema and real SQL, not a fake.
- **The SMS module → a fake phone** (`tests/stubs/expo.js`) that records messages instead of sending them, and can simulate "no signal".
- **`expo-notifications` → a fake scheduler** that stores alarms in an array, so the scheduler tests can count them.
- **`fetch` → a fake server** in the AI tests, so they need no key and no internet.

## How the box recognition is tested

We cannot ship real box photos in a test suite, so `tests/boxes.ts` draws them: five box designs (base colour, coloured band, text lines, a logo) on a wooden table, photographed with changes of brightness (0.7 to 1.25), warm indoor light, noise, size (box filling 70% to 95% of the photo), position and rotation (0, 90, 180, 270 degrees). Each photo then goes through the same steps as on the phone: central square, 40 x 40 pixels, saved as JPEG, decoded again.

The weights and thresholds in `src/lib/fingerprint.ts` (`MATCH` and the crop size) were chosen by running these tests: with them, 200 random photos give 95% recognised, 0 wrong, and 60 photos of a box that is not the patient's are all rejected. Larger safety margins removed no errors and only added "not sure" answers.

Limit: these are simulated photos. The next step is to measure on real boxes photographed by patients.

## What is not automated

Screens, sound, vibration, real notifications, the camera and real SMS are tested by hand on Android phones with the APK. The Kotlin SMS module is compiled by EAS during the APK build.
