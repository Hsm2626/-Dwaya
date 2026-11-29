# Dwaya

Dwaya is a mobile app that reads each medicine dose aloud in Moroccan Darija, for patients who cannot read their prescription. The pharmacist sets it up once at the counter. After that, the phone rings at every dose time and says exactly what to take. The patient can show a box to the phone to check it is the right one. If a dose is not confirmed, a relative gets an SMS.

Built for the neoCedrus Hackathon 2026 (Tech for Inclusivity), Al Akhawayn University.

![Six screens: home, the reminder in Darija, "Show me the box" recognising the right box and catching the wrong one, the 30-day report, the family safety net](docs/images/screens.png)

## The problem

- 58% of Moroccans aged 60 and over cannot read or write (HCP, 2024 census: 41.9% of people aged 60+ are literate).
- In a 2024 study of 922 hypertension patients in Marrakech, 82.4% did not take their treatment as prescribed, and 46.7% had simply forgotten their pills that day (Belayachi et al., PLOS Global Public Health, 2024).
- Prescriptions, boxes, leaflets and reminder apps all expect the patient to read.

## What the app does

| Feature | What it does | Needs internet |
|---|---|---|
| Spoken reminders | At each dose time the phone rings and reads the dose in Darija (or Arabic, French, English), with a photo of the box. One green button records the dose. | No |
| Show me the box | The patient photographs a box. The phone says "yes, this one", "no, not this one, look for ..." or "I am not sure". | No |
| Family safety net | If a dose is not confirmed within the chosen delay (30 min by default), a relative gets one SMS. | No (phone network) |
| 30-day report | For the pharmacist: share of doses taken per medicine and per time of day, computed in SQL. | No |
| Read my medicine | A photo of the leaflet gives five essentials, read aloud, with an allergy check. | Yes, for the scan only |
| Emergency buttons | One button calls the pharmacy, one calls 141 (SAMU), with a medical card to read to the responder. | No (phone line) |

A relative can record the reminder in their own voice, for example in Tamazight.

## How it is built

![Architecture: four layers on the phone; the parts built this weekend in orange](docs/images/architecture.png)

Everything runs on the phone. The only network call is the leaflet scan.

| Layer | What it contains |
|---|---|
| Front end | 11 screens (React Navigation), shared UI components, 4 languages with right-to-left support |
| State | A Zustand store in memory, written through an ordered queue to a SQLite database (13 tables) |
| Services (on the phone) | Alarm scheduler, Darija sentence engine, box recognition, family alerts, voice, AI scan client |
| Device | Expo modules (notifications, text-to-speech, camera, SQLite, background task) and our own Kotlin module that sends SMS |

The three pieces we engineered:

- **Box recognition** (`src/lib/fingerprint.ts`): each box photo becomes a colour histogram (27 values) and a 64-bit difference hash taken in 4 rotations, after light correction. A photo is matched only against the patient's own boxes, and the answer is "yes" only when the closest box is clearly closer than the second. On 200 simulated photos: 95% recognised, 0 wrong, every unknown box rejected. See [docs/architecture.md](docs/architecture.md).
- **The database** (`src/db`): SQLite with foreign keys, CHECK constraints, transactions and versioned migrations. See [docs/database.md](docs/database.md).
- **The SQL** (`src/db/repo.ts`): the 30-day report and the missed-dose detection are recursive-CTE queries; a UNIQUE constraint guarantees one SMS per missed dose.

![The SQL report: a recursive CTE builds the expected doses, a LEFT JOIN with the dose log counts what happened](docs/images/sql-report.png)

## How we built it

| # | Milestone | What we did | Software |
|---|---|---|---|
| 1 | Problem and idea | Who is left out, with data (census, adherence study) | HCP 2024 census, PLOS Global Public Health |
| 2 | Design | Screens for people who cannot read; Chen, Crow's Foot, 3NF, PostgreSQL schema | PlantUML, PostgreSQL DDL |
| 3 | Set-up | Windows laptops, our Android phones as test devices | Node.js, npm, PowerShell, Expo CLI, Expo Go |
| 4 | MVP: reminders that speak | Scheduler, Darija sentence engine, 4 languages, emergency buttons | React Native, Expo SDK 58, TypeScript, React Navigation, Zustand |
| 5 | Leaflet scan | Strict JSON prompt; fallback to the next model after "503 busy" errors | Gemini API, Claude API |
| 6 | First APK, then tests | Cloud build installed on our phones; 41 automated tests and CI | EAS Build (Metro, Hermes, Gradle), esbuild, GitHub Actions |
| 7 | Database and new features (hackathon weekend) | SQLite, box recognition, family SMS, SQL report | expo-sqlite, jpeg-js, Kotlin (Android SmsManager), WorkManager |
| 8 | Quality and release (hackathon weekend) | 76 tests, thresholds measured on 200 simulated photos, APK rebuilt | Node SQLite, GitHub Actions, EAS Build |

Milestones 1 to 6 were done before the hackathon; 7 and 8 during the weekend of November 27 to 29, 2026. Throughout, we used Claude (an AI assistant) as a pair programmer.

## Tech stack

| | |
|---|---|
| Language | TypeScript 6, strict mode; Kotlin for the SMS module |
| Framework | React Native 0.88 with Expo SDK 58 |
| Navigation | React Navigation 7 (native stack) |
| Data | expo-sqlite (SQLite), Zustand 5 for the in-memory copy |
| Reminders | expo-notifications (exact alarms on Android, action buttons, snooze) |
| Background | expo-background-task (Android WorkManager) for the family check |
| Voice | expo-speech (text-to-speech), expo-audio (ringtone and family recordings) |
| Camera and images | expo-image-picker, expo-image-manipulator, jpeg-js |
| AI scan | Gemini or Claude vision API over HTTPS, strict JSON answers |
| Security | expo-secure-store for the API key |
| Build and checks | EAS Build (Android APK), GitHub Actions (type check and tests) |

## Project structure

```
App.tsx                  app entry: database start-up, navigation, reminders, family check
index.ts                 registers the app and the background task
src/
  screens/               the 11 screens (Home, Reminder, BoxCheck, Scan, EditMed, Emergency, ...)
  components/            shared UI: buttons, fields, time picker, voice recorder, ...
  db/
    schema.ts            the 13 tables, constraints and migrations
    connection.ts        opens SQLite, runs migrations, ordered write queue
    repo.ts              every SQL statement of the app (report, alerts, import, ...)
  lib/
    fingerprint.ts       box recognition: light correction, histogram, dHash, matching
    boxImage.ts          photo -> 40 x 40 pixels -> fingerprint
    familyAlert.ts       missed-dose check and SMS
    sms.ts               SMS through our native module, or the SMS app as fallback
    backgroundTasks.ts   the Android background check
    notifications.ts     alarm scheduler (rescheduleAll)
    reminderText.ts      Darija sentence engine
    ai.ts                leaflet scan: prompt, model fallback, JSON validation
  store/useStore.ts      in-memory copy of the data, written through to SQLite
  i18n/                  299 interface strings in 4 languages, right-to-left helpers
modules/dwaya-sms/       our Android native module (Kotlin, SmsManager)
tests/                   76 automated tests (npm test)
docs/                    architecture, database, build and testing guides, diagrams
pitch/                   the two pitch decks
```

## Run it

You need Node.js 22 or newer.

```bash
npm install
npx expo start --tunnel
```

Expo Go is enough to try the app, but the SMS is sent automatically only in the APK. Full steps for Windows, building the APK and iPhone options: [docs/build-and-install.md](docs/build-and-install.md).

The leaflet scan needs a Gemini or Claude API key, entered in the app under Settings. Everything else works without a key and without internet.

## Tests

```bash
npx tsc --noEmit   # type check, 0 errors
npm test           # 76 tests
```

The tests run the app's real SQL on Node's built-in SQLite, check the box recognition on 200 simulated photos, and test the family SMS with a fake phone. GitHub Actions runs both commands on every push. See [docs/testing.md](docs/testing.md).

## Pitch

| File | What it is |
|---|---|
| [pitch/Dwaya_Pitch_1_3min.pptx](pitch/Dwaya_Pitch_1_3min.pptx) | Preliminary round deck (3 minutes), with backup slides |
| [pitch/Dwaya_Pitch_2_5min.pptx](pitch/Dwaya_Pitch_2_5min.pptx) | Final round deck (5 minutes, live demo), with backup slides |


## Team

Hiba Jaddar, Houssam Eddine El Mansour, Ahmed Amine Feddoul



