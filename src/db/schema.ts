/**
 * Dwaya's on-phone database (SQLite).
 *
 * The tables follow our Crow's Foot design (docs/database.md), adapted to one patient per phone,
 * plus three tables for the features added this weekend: box fingerprints, family contacts and
 * family alerts. Rules that must always hold are written as constraints, so the database refuses
 * bad data even if a screen, the AI scan or a bug tries to write it.
 *
 * Migrations: PRAGMA user_version stores the schema version. Each entry of MIGRATIONS moves the
 * database one version up, inside one transaction.
 */

const TIME = (col: string) => `${col} GLOB '[0-2][0-9]:[0-5][0-9]' AND ${col} <= '23:59'`;
const DATE = (col: string) => `${col} GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'`;

export const SCHEMA_V1 = `
CREATE TABLE device_settings (
  id                 INTEGER PRIMARY KEY CHECK (id = 1),          -- single-row table
  setup_done         INTEGER NOT NULL DEFAULT 0 CHECK (setup_done IN (0, 1)),
  pin                TEXT    NOT NULL DEFAULT '0000' CHECK (length(pin) BETWEEN 4 AND 8 AND pin NOT GLOB '*[^0-9]*'),
  ambulance_number   TEXT    NOT NULL DEFAULT '141',
  ai_model           TEXT    NOT NULL DEFAULT '',
  subscription_until TEXT    CHECK (subscription_until IS NULL OR ${DATE('subscription_until')})
);

CREATE TABLE patient (
  patient_id      INTEGER PRIMARY KEY CHECK (patient_id = 1),     -- one patient per phone
  full_name       TEXT    NOT NULL DEFAULT '',
  language        TEXT    NOT NULL DEFAULT 'dj' CHECK (language IN ('dj', 'ar', 'fr', 'en')),
  speech_rate     REAL    NOT NULL DEFAULT 0.85 CHECK (speech_rate BETWEEN 0.3 AND 1.5),
  repeat_voice    INTEGER NOT NULL DEFAULT 1 CHECK (repeat_voice IN (0, 1)),
  other_allergies TEXT    NOT NULL DEFAULT ''
);

CREATE TABLE pharmacy (
  pharmacy_id INTEGER PRIMARY KEY CHECK (pharmacy_id = 1),
  name        TEXT NOT NULL DEFAULT '',
  phone       TEXT NOT NULL DEFAULT '',
  opens_at    TEXT NOT NULL DEFAULT '09:00' CHECK (${TIME('opens_at')}),
  closes_at   TEXT NOT NULL DEFAULT '21:00' CHECK (${TIME('closes_at')})
);

CREATE TABLE allergy (
  allergy_code TEXT PRIMARY KEY            -- 'penicillin', 'aspirin', ... (src/data/allergies.ts)
);

CREATE TABLE patient_allergy (
  patient_id   INTEGER NOT NULL REFERENCES patient (patient_id) ON DELETE CASCADE,
  allergy_code TEXT    NOT NULL REFERENCES allergy (allergy_code),
  PRIMARY KEY (patient_id, allergy_code)
);

CREATE TABLE medicine (
  medicine_id TEXT PRIMARY KEY,
  brand_name  TEXT NOT NULL CHECK (length(trim(brand_name)) > 0),
  spoken_name TEXT NOT NULL DEFAULT '',     -- the name in Arabic letters, for the voice
  color       TEXT NOT NULL DEFAULT '#F8FAFC',
  photo_uri   TEXT
);

CREATE TABLE treatment (
  treatment_id  TEXT PRIMARY KEY,
  patient_id    INTEGER NOT NULL DEFAULT 1 REFERENCES patient (patient_id) ON DELETE CASCADE,
  medicine_id   TEXT    NOT NULL REFERENCES medicine (medicine_id) ON DELETE CASCADE,
  dose_amount   REAL    NOT NULL CHECK (dose_amount > 0 AND dose_amount <= 60),  -- same limit as the form
  unit          TEXT    NOT NULL CHECK (unit IN ('pill', 'capsule', 'sachet', 'spoon', 'drop', 'puff', 'ml', 'injection')),
  food_rule     TEXT    NOT NULL CHECK (food_rule IN ('before', 'after', 'with', 'empty', 'any')),
  start_date    TEXT    NOT NULL CHECK (${DATE('start_date')}),
  duration_days INTEGER CHECK (duration_days IS NULL OR duration_days BETWEEN 1 AND 3650),  -- NULL = long-term
  voice_uri     TEXT,
  note          TEXT,
  created_at    TEXT    NOT NULL,           -- ISO time, UTC
  created_local TEXT    NOT NULL            -- 'YYYY-MM-DD HH:MM' local time: doses before this are not expected
);
-- end_date is derived (start_date + duration_days - 1), so it is not stored.

CREATE TABLE dose_time (
  treatment_id TEXT NOT NULL REFERENCES treatment (treatment_id) ON DELETE CASCADE,
  time         TEXT NOT NULL CHECK (${TIME('time')}),
  PRIMARY KEY (treatment_id, time)
);

-- Weak entity: a dose log only exists for a treatment. Its key includes the owner's key.
CREATE TABLE dose_log (
  treatment_id TEXT NOT NULL REFERENCES treatment (treatment_id) ON DELETE CASCADE,
  dose_date    TEXT NOT NULL CHECK (${DATE('dose_date')}),
  dose_time    TEXT NOT NULL CHECK (${TIME('dose_time')}),
  status       TEXT NOT NULL CHECK (status IN ('taken', 'skipped')),
  confirmed_at TEXT NOT NULL,
  PRIMARY KEY (treatment_id, dose_date, dose_time)
);
CREATE INDEX idx_dose_log_date ON dose_log (dose_date);

-- The AI leaflet summary is stored as one validated JSON document: it is always read whole.
CREATE TABLE leaflet_summary (
  medicine_id TEXT PRIMARY KEY REFERENCES medicine (medicine_id) ON DELETE CASCADE,
  language    TEXT NOT NULL CHECK (language IN ('dj', 'ar', 'fr', 'en')),
  confidence  TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
  source      TEXT NOT NULL CHECK (source IN ('ai', 'example')),
  created_at  TEXT NOT NULL,
  body_json   TEXT NOT NULL CHECK (json_valid(body_json))
);

-- "Show me the box": the visual fingerprint of each photo of a medicine box.
CREATE TABLE box_fingerprint (
  fingerprint_id INTEGER PRIMARY KEY AUTOINCREMENT,
  medicine_id    TEXT NOT NULL REFERENCES medicine (medicine_id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('box', 'extra')),
  dhash          TEXT NOT NULL CHECK (length(dhash) = 16 AND dhash NOT GLOB '*[^0-9a-f]*'),  -- 64-bit perceptual hash, hex
  histogram      TEXT NOT NULL CHECK (json_valid(histogram) AND json_array_length(histogram) = 27),
  created_at     TEXT NOT NULL
);
CREATE INDEX idx_fingerprint_medicine ON box_fingerprint (medicine_id);

-- Family safety net.
CREATE TABLE family_contact (
  contact_id      INTEGER PRIMARY KEY CHECK (contact_id = 1),
  name            TEXT    NOT NULL DEFAULT '',
  phone           TEXT    NOT NULL DEFAULT '',
  enabled         INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  alert_after_min INTEGER NOT NULL DEFAULT 30 CHECK (alert_after_min BETWEEN 1 AND 240)
);

-- One row per alert sent. The UNIQUE constraint guarantees at most one SMS per missed dose time,
-- even if the background check and the open app run at the same moment.
CREATE TABLE family_alert (
  alert_id   INTEGER PRIMARY KEY AUTOINCREMENT,
  dose_date  TEXT NOT NULL CHECK (${DATE('dose_date')}),
  dose_time  TEXT NOT NULL CHECK (${TIME('dose_time')}),
  medicines  TEXT NOT NULL,
  channel    TEXT NOT NULL CHECK (channel IN ('sms', 'composer')),
  created_at TEXT NOT NULL,
  UNIQUE (dose_date, dose_time)
);

INSERT INTO device_settings (id) VALUES (1);
INSERT INTO patient (patient_id) VALUES (1);
INSERT INTO pharmacy (pharmacy_id) VALUES (1);
INSERT INTO family_contact (contact_id) VALUES (1);
`;

/** MIGRATIONS[i] moves the database from version i to version i + 1. */
export const MIGRATIONS: string[] = [SCHEMA_V1];
export const SCHEMA_VERSION = MIGRATIONS.length;
