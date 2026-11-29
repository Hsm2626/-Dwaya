# Database design

We designed the data in four steps: conceptual model (Chen), entity relationship diagram (Crow's Foot), logical model (relations in third normal form) and physical design. The physical design is built: the app stores everything in a SQLite database on the phone (`src/db`).

The diagram sources are in [diagrams/](diagrams/): `dwaya_chen.puml`, `dwaya_crowsfoot.puml` (PlantUML) and `schema.sql` (PostgreSQL).

## 1. Conceptual model (Chen)

![Chen diagram](images/chen.png)

Seven entities:

| Entity | What it is | Key |
|---|---|---|
| PHARMACY | A neighbourhood pharmacy that uses Dwaya | pharmacy_id |
| PATIENT | A person whose treatment is set up in the app | patient_id |
| ALLERGY | A known allergy (penicillin, iodine, NSAIDs, ...) | allergy_id |
| TREATMENT | One medicine prescribed to one patient, with dose and times | treatment_id |
| MEDICINE | A product, as printed on the box | medicine_id |
| LEAFLET SUMMARY | The short summary produced by the leaflet scan | summary_id |
| DOSE LOG | One dose, taken or skipped (weak entity) | treatment + dose_date + dose_time |

Six relationships:

| Relationship | Between | Cardinality | Notes |
|---|---|---|---|
| SUBSCRIBES AT | PATIENT, PHARMACY | M:N | Has its own attributes: start_date, end_date |
| HAS | PATIENT, ALLERGY | M:N | |
| FOLLOWS | PATIENT, TREATMENT | 1:N | |
| USES | TREATMENT, MEDICINE | N:1 | Many treatments can use the same medicine |
| DESCRIBED BY | MEDICINE, LEAFLET SUMMARY | 1:N | One summary per language |
| RECORDS | TREATMENT, DOSE LOG | 1:N, identifying | A dose log cannot exist without its treatment (total participation) |

Special attributes:

- **Multivalued**: `dose_times` (a treatment can be taken at 08:00, 14:00 and 20:00) and `warnings` (a summary has several).
- **Derived**: `end_date` of a treatment = start_date + duration_days − 1. It is computed, never stored.
- **Partial key**: `dose_date` and `dose_time` identify a dose log only together with its treatment.

## 2. Entity relationship diagram (Crow's Foot)

![Crow's Foot diagram](images/crowsfoot.png)

How to read the line ends: `||` exactly one, `o<` zero or many, `|<` one or many.

- A treatment has **one or many** dose times (a treatment without a time makes no sense).
- A treatment has **zero or many** dose logs (a new treatment has no history yet).
- Every foreign key sits on the "many" side of its relationship.

## 3. Logical model: 11 relations

Primary keys are underlined in the diagrams; here PK and FK are written out.

```
PHARMACY        (pharmacy_id PK, name, phone, city, opens_at, closes_at)
PATIENT         (patient_id PK, full_name, phone, language, created_at)
SUBSCRIPTION    (subscription_id PK, patient_id FK, pharmacy_id FK, start_date, end_date, monthly_fee_mad, status)
ALLERGY         (allergy_id PK, name, family)
PATIENT_ALLERGY (patient_id PK FK, allergy_id PK FK)
MEDICINE        (medicine_id PK, brand_name, spoken_name, active_ingredient, form)
TREATMENT       (treatment_id PK, patient_id FK, medicine_id FK, dose_amount, unit, food_rule, start_date, duration_days, photo_uri, voice_uri)
DOSE_TIME       (treatment_id PK FK, time PK)
DOSE_LOG        (treatment_id PK FK, dose_date PK, dose_time PK, status, confirmed_at)
LEAFLET_SUMMARY (summary_id PK, medicine_id FK, language, purpose, how_to_take, confidence)
SUMMARY_POINT   (summary_id PK FK, position PK, kind, text)
```

### Mapping rules we applied

| Conceptual element | Becomes | Example |
|---|---|---|
| 1:N relationship | Foreign key on the N side | `TREATMENT.patient_id` |
| M:N relationship | A bridge table with both keys | `PATIENT_ALLERGY`; `SUBSCRIPTION` (with its own id, because a patient can renew at the same pharmacy many times) |
| Multivalued attribute | Its own table | `DOSE_TIME`, `SUMMARY_POINT` (warnings, side effects, when to stop and call) |
| Weak entity | Table whose key includes the owner's key | `DOSE_LOG (treatment_id, dose_date, dose_time)` |
| Derived attribute | Not stored | `end_date` |

### Normalization

- **1NF**: every column holds one value. There are no lists in a column: dose times and warnings got their own tables.
- **2NF**: in tables with a composite key, every other column depends on the whole key. In `DOSE_LOG`, `status` depends on the treatment, the date and the time together, not on one of them.
- **3NF**: no column depends on another non-key column. A medicine's name is stored once, in `MEDICINE`, not copied into every treatment. A pharmacy's phone is stored once, in `PHARMACY`.

## 4. Physical design

### Built: SQLite on the patient's phone

![The main tables on the phone](images/database-schema.png)

The schema is in [`src/db/schema.ts`](../src/db/schema.ts); every SQL statement the app runs is in [`src/db/repo.ts`](../src/db/repo.ts).

**Why SQLite**

| Need | What SQLite gives |
|---|---|
| Works without internet or a server | The database is one file in the app's private folder. No hosting cost. |
| Never half-save a dose | Transactions: the answer for three medicines of one dose time is saved together, or not at all. |
| Refuse impossible data, whatever writes it | Constraints: CHECK and FOREIGN KEY rules are enforced by the database itself, even if the AI scan, a screen or a bug tries to write bad values. |
| Reports without loops | SQL: the 30-day report and the missed-dose check are single queries. |
| Grow into a server | Same relational model as the planned PostgreSQL database. |

What we replaced: versions before this one kept everything as one JSON document in AsyncStorage, rewritten on every change, with no rules and no queries. On the first start after the update, `importLegacy()` moves that document into the tables in one transaction (cleaning old values so they pass the constraints) and deletes it.

**The 13 tables**

| Table | Purpose | Key | Notable rules |
|---|---|---|---|
| device_settings | PIN, ambulance number, setup flag | id = 1 | PIN: 4 to 8 digits |
| patient | The one patient of this phone | patient_id = 1 | language in (dj, ar, fr, en); speech rate 0.3 to 1.5 |
| pharmacy | The patient's pharmacy | pharmacy_id = 1 | opening times are valid HH:MM |
| allergy | Known allergy codes | allergy_code | reference data |
| patient_allergy | Bridge patient - allergy | (patient_id, allergy_code) | both foreign keys |
| medicine | The box: name, spoken name, photo | medicine_id | name not empty |
| treatment | Dose, unit, food rule, dates | treatment_id | dose > 0 and <= 60; unit and food rule from closed lists; duration 1 to 3650 days or NULL (long-term) |
| dose_time | Multivalued dose times | (treatment_id, time) | valid HH:MM |
| dose_log | Weak entity: one answer per dose | (treatment_id, dose_date, dose_time) | status in (taken, skipped) |
| leaflet_summary | AI leaflet summary | medicine_id | JSON document, json_valid() |
| box_fingerprint | Fingerprints for "Show me the box" | fingerprint_id | 16 hex characters; 27 histogram values |
| family_contact | The relative to warn | contact_id = 1 | delay 1 to 240 minutes |
| family_alert | Alerts sent | alert_id | UNIQUE (dose_date, dose_time): one SMS per missed dose |

Single-row tables (`... = 1`) hold the one patient and the settings of this phone.

**From the logical model to the phone**

| Logical model (11 relations) | On the phone |
|---|---|
| PATIENT, PHARMACY | patient and pharmacy, one row each, because one patient uses one phone |
| ALLERGY, PATIENT_ALLERGY, MEDICINE, TREATMENT, DOSE_TIME, DOSE_LOG | same tables, same keys |
| LEAFLET_SUMMARY + SUMMARY_POINT | leaflet_summary with a validated JSON column: the summary is produced by the AI and always read whole |
| SUBSCRIPTION | server only (below) |
| (new) | box_fingerprint, family_contact, family_alert, device_settings |

On the phone each treatment has its own medicine row (same id), because the box photo and the family voice recording belong to that prescription. On the server, MEDICINE would be shared between patients.

**Engineering details**

- `PRAGMA foreign_keys = ON` on every connection. Child rows use `ON DELETE CASCADE`: deleting a medicine removes its treatment, dose times, history, summary and fingerprints.
- Saves use `INSERT ... ON CONFLICT DO UPDATE` (UPSERT), never `INSERT OR REPLACE`. REPLACE deletes the old row first, and the cascade would then wipe that medicine's history. `tests/database.test.ts` checks this.
- Migrations: `PRAGMA user_version` stores the schema version; each migration runs in one transaction (`migrate()` in `connection.ts`).
- Writes go through one ordered queue (`serial()`), so two quick actions never interleave inside each other's transaction.
- Times are stored as `HH:MM` and dates as `YYYY-MM-DD`, so text comparison is time order. `created_local` (`YYYY-MM-DD HH:MM`) marks when a treatment was added: doses before it are not expected.
- `PRAGMA journal_mode = WAL` where available: readers do not wait for writers.

**The two main queries**

The 30-day report (`adherenceReport`) and the missed-dose check (`pendingFamilyAlerts`) share one idea: generate every dose that *should* exist, then compare with what happened.

```sql
WITH RECURSIVE calendar(day) AS (            -- every day of the period
  SELECT ?1
  UNION ALL SELECT date(day, '+1 day') FROM calendar WHERE day < ?2
),
expected AS (                                -- every dose that should exist
  SELECT t.treatment_id, m.brand_name, dt.time AS slot, c.day,
         c.day || ' ' || dt.time AS at_local, t.created_local
  FROM calendar c
  JOIN treatment t ON c.day >= t.start_date
   AND (t.duration_days IS NULL OR c.day <= date(t.start_date, '+' || (t.duration_days - 1) || ' days'))
  JOIN medicine m ON m.medicine_id = t.medicine_id
  JOIN dose_time dt ON dt.treatment_id = t.treatment_id
)
SELECT ... COUNT(*) AS due, SUM(l.status = 'taken') AS taken, SUM(l.status IS NULL) AS missed
FROM expected e
LEFT JOIN dose_log l ON l.treatment_id = e.treatment_id AND l.dose_date = e.day AND l.dose_time = e.slot
WHERE e.at_local >= e.created_local ...
GROUP BY ...;
```

- The report groups by medicine, and by time of day (morning before 12:00, afternoon before 17:00, evening before 22:00, night). A dose counts once it is answered, or once its 3-hour window has passed without an answer.
- The missed-dose check keeps unanswered doses older than the chosen delay but younger than 6 hours, with no row in `family_alert` yet. The sender then claims the dose time with `INSERT OR IGNORE INTO family_alert`: the UNIQUE constraint makes sure only one SMS is sent per dose time.

### Optional later: PostgreSQL for a pharmacy dashboard

Dwaya needs no server: the pharmacist reads the 30-day report on the patient's phone. If pharmacies later want to follow patients between visits, the data would need a server. [diagrams/schema.sql](diagrams/schema.sql) creates the 11 tables of the logical model in PostgreSQL with:

- foreign keys, with `ON DELETE CASCADE` where the child cannot exist alone (dose logs, dose times),
- `CHECK` constraints for every closed list (units, food rules, statuses, languages) and for positive doses,
- indexes for the lookups the pharmacy app makes often (a patient's treatments, a pharmacy's subscriptions, logs by date).

Hosting would then cost money (a managed PostgreSQL such as Supabase Pro starts at $25 a month), which is why it is not in our plan or our costs. The phone would stay usable offline and sync with the server when it is online. This part is designed, not built.
