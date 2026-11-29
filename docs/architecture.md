# Architecture

Dwaya is one React Native app written in TypeScript. It is offline first: alarms, voice, the database, box recognition, family SMS and emergency calls all work without internet. The only network call is the leaflet scan.

![Architecture](images/architecture.png)

## The four layers

| Layer | Folder | Role |
|---|---|---|
| Front end | `src/screens`, `src/components`, `src/i18n` | What the patient and the pharmacist see and touch |
| State | `src/store/useStore.ts`, `src/db` | An in-memory copy for the screens, written through to the SQLite database (13 tables) |
| Services (on the phone) | `src/lib` | Logic with no user interface: scheduler, sentence engine, box recognition, family alerts, voice, AI client, dates |
| Device | Expo modules, `modules/dwaya-sms` | Notifications, text-to-speech, audio, camera, SQLite, secure storage, files, background task, and our own Kotlin module for SMS |

A layer only calls the layer below it. Screens never talk to the operating system directly; they call a function in `src/lib`, which calls an Expo module. This keeps the logic testable without a phone (see [testing.md](testing.md)).

There is no Dwaya server yet. "Services" (the back end) is the layer that runs on the phone.

How data moves: a screen calls a store action (for example `logDose`). The store updates its in-memory copy at once, so the screen redraws instantly, then queues the write to SQLite (`serial()` in `src/db/connection.ts`). The queue runs writes one after another, so two quick taps can never interleave inside each other's transaction. Reports and the family check read from SQLite directly.

## What happens, step by step

### 1. The pharmacist sets up the patient

1. First launch opens `SetupScreen`: language, patient name, allergies, pharmacy name, pharmacy phone and ambulance number (141 by default). Opening hours are set later in Settings.
2. The pharmacist adds each medicine in `EditMedScreen`: photo of the box, name, name in Arabic letters for the voice, dose and unit, food timing, dose times, number of days or long-term.
3. Each change goes to the store (`useStore.ts`) and is written to the SQLite database in one transaction (see [database.md](database.md)). If the medicine has a new box photo, its fingerprint for "Show me the box" is computed and saved too.
4. Screens that change the treatment (`EditMed`, `Settings`) need the pharmacist PIN. A correct PIN unlocks them for 5 minutes.

### 2. The alarms are scheduled

1. `useReminderSync` in `App.tsx` listens to the store. When medicines, logs, language or setup change, it waits 600 ms (to group quick edits) and calls `rescheduleAll()` in `src/lib/notifications.ts`.
2. `rescheduleAll()` cancels the regular alarms (it keeps pending snoozes and test alarms) and rebuilds them from the medicine list, one time slot at a time:
   - If a time slot still runs for more than 45 days (a long-term medicine, for example), it gets **one daily repeating alarm**.
   - Otherwise it gets **one alarm per remaining day**, so it stops by itself after the last dose. Days where the dose is already taken or skipped are not scheduled.
3. Operating system limits: Android allows about 500 alarms per app, so we use at most 400. iPhone keeps only 64 pending notifications per app, so on iPhone we schedule the 58 soonest and refill the list every time the app is opened.
4. On Android, alarms use exact-alarm delivery (`alarmClock`) when the permission is granted, so they ring on time even in battery saving mode. `RECEIVE_BOOT_COMPLETED` lets them survive a restart.

### 3. The phone rings

1. At dose time the notification arrives with the Dwaya ringtone (`assets/sounds/ring.wav`), vibration and two buttons: **I took it** and **Remind me in 10 min**.
2. If the patient taps the notification, `useNotificationRouting` in `App.tsx` opens `ReminderScreen` for that time slot. If the patient presses **I took it** on the notification itself, the app opens, logs the dose and goes to the home screen. **Remind me in 10 min** schedules a new alarm 10 minutes later.
3. In Expo Go, where the notification module is not always available, `useInAppReminders` checks every 15 seconds while the app is open and opens the reminder screen itself.

### 4. The phone speaks

1. `ReminderScreen` keeps the screen awake, vibrates, plays the ringtone, then speaks.
2. If a relative recorded a voice message for a medicine, that recording plays. Otherwise `reminderSentence()` builds the sentence and `speak()` reads it with text-to-speech. If "repeat" is on, it speaks again after 1.5 seconds.
3. The patient presses **I took it**. `logDose()` updates the in-memory copy and writes one `dose_log` row per medicine of that dose time, in one transaction (`repo.logDoses`). The store changes, so the alarms are rebuilt (the taken dose will not ring again).

### 5. The Darija sentence engine (`src/lib/reminderText.ts`)

Phone voices read Arabic, but they do not know Darija grammar. We build the sentence ourselves:

- `doseText(amount, unit, lang)` writes the dose with Darija number agreement. One pill is `حبة وحدة`, two pills is `جوج حبات` (dual form), three or more is `تلاتة د الحبات`. Halves have their own words (`نص حبة`, `حبة ونص`).
- Food timing and units become natural phrases (`من بعد الماكلة`, "after eating").
- `transliterate()` (`src/lib/transliterate.ts`) spells French medicine names in Arabic letters, so the Arabic voice can say "Doliprane" as `دوليبران`. The pharmacist can correct this spelling in the form.
- `reminderSentence(meds, lang, patientName)` puts it together: greeting with the patient's name, "it is medicine time", each dose, and "press the green button".

For example, for Doliprane, 1 pill, after food:
`السلام عليكم فاطمة. دابا وقت الدوا. خود حبة وحدة ديال دوليبران من بعد الماكلة. منين تشربو، ورك على البوطونة الخضرا. الله يجيب الشفا.`
("Hello Fatima. It is medicine time. Take one tablet of Doliprane after eating. When you have taken it, press the green button. Get well soon.")

### 6. The voice (`src/lib/speech.ts`, `src/lib/audio.ts`)

- `speech.ts` picks the best installed voice for the language. On Android, Google voices whose id contains `local` work offline, so they are preferred. For Arabic, a Moroccan or Maghreb voice is preferred if the phone has one.
- `audio.ts` plays the ringtone and the family recordings, and records new ones with the microphone. Recordings are saved as files in the app's private folder.

### 7. The leaflet scan (`src/lib/ai.ts`, `ScanScreen`)

1. The patient or pharmacist takes up to 4 photos of the leaflet or box, with the camera or from the gallery.
2. Each photo is resized to at most 1,600 px wide and saved as JPEG at quality 0.72, then encoded in base64. This keeps the upload small.
3. `analyzeLeaflet()` detects the provider from the key: `AIza...` or `AQ....` is Gemini, `sk-ant-...` is Claude.
4. The prompt sets strict rules: use only what is visible in the photos, never invent doses, short sentences, write in Darija (or the chosen language), keep medicine names in Latin letters, and answer with one JSON object only.
5. If a model answers with a temporary error (404, 408, 429, 500, 502, 503, 504 or 529), `withFallback()` tries the next model in the chain (for Gemini: 3.8 Flash, 3.7 Flash, 3.6 Flash, 3.5 Flash, 3.5 Flash-Lite).
6. The answer is parsed and checked field by field. If the photo is not a medicine document, the scan is refused. Values outside the allowed lists (unknown units, negative doses, more than 6 doses a day) are dropped instead of trusted.
7. The app runs its own allergy check (`findAllergyMatches()` in `src/data/allergies.ts`) on the medicine name and active ingredients, independently of the AI.
8. The summary is saved with the medicine, so it can be read again offline.

### 8. Show me the box (`src/lib/fingerprint.ts`, `src/lib/boxImage.ts`, `BoxCheckScreen`)

![Box recognition pipeline](images/box-check.png)

The patient is not sure which box to take. From the reminder (or from Home) she taps **Show me the box** and photographs a box.

1. **Shrink.** `boxImage.ts` keeps the central square of the photo (phone photos are tall, boxes are wide) and reduces it to 40 x 40 pixels with the native image library. jpeg-js gives us the pixel values in JavaScript.
2. **Crop.** The middle 70% (28 x 28) is kept, so the table or the hand counts less.
3. **Light correction.** Each colour channel is scaled so its brightest 3% of pixels reach full brightness ("white patch"). A dim room, a window or yellow indoor light then give the same colours.
4. **Fingerprint.**
   - Colour histogram, 27 values: 12 hues of 30 degrees x dark/bright, plus black, grey and white. Every border between bins is soft (a pixel near a border is shared between both bins), so a small change of light does not make whole areas jump bins.
   - Difference hash (dHash), 64 bits: the grey image is shrunk to 9 x 8 and each cell is compared with its right neighbour. It describes the layout (band, text block, logo). The photo is hashed in 4 rotations (0, 90, 180, 270 degrees), so a box held sideways or upside down still matches.
5. **Distance** to each reference photo = 0.65 x colour difference (1 - histogram intersection) + 0.35 x shape difference (smallest Hamming distance over the 4 rotations / 64). Each medicine keeps its closest photo.
6. **Decision** (`matchBox`): "match" if the closest medicine is at most 0.30 away and at least 0.06 closer than the second; "none" (not one of her boxes) from 0.45; otherwise "unsure".
7. **What she hears** depends on the medicines due now: "Yes, this is Doliprane. Take two tablets.", "No. This is Amlor, it is not time for it. Look for Doliprane.", "This box is not one of your medicines. Do not take it, and ask your pharmacist.", or "I am not sure, compare with the photo on the screen."

Reference photos: the box photo taken when the medicine is added, plus any extra photos added from the medicine page ("Add another photo of the box"). Fingerprints are stored in the `box_fingerprint` table (about 200 bytes each). Photos saved before this feature existed get their fingerprint on the next start.

Why this design: we compare a photo only with the patient's own 2 to 6 boxes, so the task is a choice among a few known candidates, not open-world object recognition. That makes simple features enough, and lets the app work offline on any phone, with no training data, no model to download and no cost per check. Every answer can be explained: the two closest distances are shown under the answer.

The weights and thresholds were chosen by measurement (`tests/box-check.test.ts`): on 200 simulated photos (dim, bright, warm light, noise, off-centre, sideways, upside down), 95% are recognised with 0 wrong answers, and 60 of 60 photos of a box that is not the patient's are rejected. These are simulated photos; measuring on real boxes is the next step.

### 9. Family safety net (`src/lib/familyAlert.ts`, `src/lib/sms.ts`, `src/lib/backgroundTasks.ts`)

1. In Settings the pharmacist enters a relative's name and number, ticks "Send an SMS if a dose is missed" and chooses the delay (30, 60 or 120 minutes; 1 minute for testing). Android asks for the SMS permission.
2. `checkFamilyAlerts()` runs every 30 seconds while the app is open, and from an Android background task (WorkManager, about every 15 minutes; later when the phone is in deep sleep).
3. One SQL query (`repo.pendingFamilyAlerts`) finds the dose times of today or yesterday with at least one unanswered medicine, older than the delay but not older than 6 hours, and with no alert sent yet.
4. For each one, the app first inserts a row in `family_alert`. The table has `UNIQUE (dose_date, dose_time)`, so if two checks run at the same moment, only one insert succeeds and only one SMS is sent. The read and the insert run inside the ordered write queue, so a dose confirmed a moment earlier is already saved.
5. The SMS is sent by our native module `modules/dwaya-sms` (Kotlin, Android `SmsManager`) from the patient's own SIM, with no internet. If sending fails, the row is deleted and the next check tries again.
6. Without the native module (Expo Go, iPhone), the SMS app opens with the number and message ready, only while the app is open.

The message is in the app's language, for example: "Dwaya: Fatima has not confirmed the 09:20 dose (Doliprane 1000 mg). Please give them a call."

### 10. Emergency (`EmergencyScreen`)

Two buttons on the home screen: the pharmacy and 141. Each opens a screen with one large call button and a medical card (patient name, allergies, current medicines and doses) to read to whoever answers. If the pharmacy is closed, the screen says so and offers the ambulance.

### 11. Crash recovery (`src/lib/crashGuard.ts`, `src/components/ErrorBoundary.tsx`)

A start that crashes must not crash every start after it. The app writes a start-up stage ("starting", "backfill", "ok") to storage. If the previous start never reached "ok", this start is in safe mode: the background work is skipped and Settings shows a yellow banner. If the crash happened while fingerprinting old box photos, that backfill is switched off for good (the photos can still be added again from the medicine screen). A fatal JavaScript error is written to a file before Android closes the app, and shown in an alert on the next start, so it can be screenshotted. A drawing error inside a screen shows an error page with a "Try again" button instead of closing the app.

## Front end

- **Navigation**: React Navigation native stack with 11 screens. Routes and their parameters are typed in `RootStackParamList` (`src/navigation.ts`), so a wrong screen name or a missing parameter fails at compile time. The reminder screen opens with a fade and has no back gesture, so it cannot be dismissed by accident.
- **Languages**: `src/i18n/strings.ts` holds 299 strings, each in Darija, Arabic, French and English. `useI18n()` returns the right one.
- **Right-to-left**: React Native normally needs an app restart to switch between right-to-left and left-to-right. We avoid that with small helpers (`directionHelpers` in `src/i18n/index.ts`) that flip rows and text alignment per component, so the language changes instantly.
- **Accessibility**: main buttons are 56 to 84 px high, every action has an icon and a colour as well as text, the medicine is recognised by the photo of its box, and every button has an accessibility label for screen readers.

## Data and privacy

- All patient data stays on the phone, in the app's private SQLite database.
- The AI key is kept in `expo-secure-store` (Android Keystore, iOS Keychain), not with the normal app data.
- Only the leaflet photos are sent out, to the AI provider, when the user starts a scan. Box photos for "Show me the box" never leave the phone.
- The family SMS goes only to the number the pharmacist enters, from the patient's own SIM.
- Dose history and family alerts older than 60 days are deleted.
- The pharmacist PIN is a convenience lock against accidental changes, not encryption.

## Known limits

- Box recognition was measured on simulated photos only. It is an aid: it never blocks a dose, and it says when it is not sure.
- Android decides when the background check runs, so with the app closed the SMS can come later than the chosen delay. A native alarm that wakes the check exactly at the delay is the next step.
- Automatic SMS is Android only (and Google Play restricts the SMS permission, so a store version would send through a server instead).
- The AI key is on the phone. In production it should sit on our server, which would call the AI provider.
- An Arabic voice reads the Darija, so some words sound formal. Family recordings solve this for any language.
- No sync yet between the patient app and a pharmacy app. The server database is designed in [database.md](database.md).
