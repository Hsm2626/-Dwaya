-- Dwaya relational schema (PostgreSQL), for the planned pharmacy app server.
-- Same 11 tables as docs/diagrams/dwaya_crowsfoot.puml. Third normal form.
-- Status: designed, not deployed yet. The patient app stores its data on the phone (see docs/database.md).

CREATE TABLE pharmacy (
  pharmacy_id   SERIAL PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  phone         VARCHAR(20)  NOT NULL,
  city          VARCHAR(60),
  opens_at      TIME,
  closes_at     TIME
);

CREATE TABLE patient (
  patient_id    SERIAL PRIMARY KEY,
  full_name     VARCHAR(120) NOT NULL,
  phone         VARCHAR(20),
  language      CHAR(2)      NOT NULL CHECK (language IN ('dj', 'ar', 'fr', 'en')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Resolves the M:N "patient subscribes at pharmacy". Own key because a patient can renew many times.
CREATE TABLE subscription (
  subscription_id SERIAL PRIMARY KEY,
  patient_id      INT NOT NULL REFERENCES patient (patient_id) ON DELETE CASCADE,
  pharmacy_id     INT NOT NULL REFERENCES pharmacy (pharmacy_id),
  start_date      DATE NOT NULL,
  end_date        DATE NOT NULL,
  monthly_fee_mad DECIMAL(6,2) NOT NULL CHECK (monthly_fee_mad >= 0),
  status          VARCHAR(10) NOT NULL CHECK (status IN ('trial', 'active', 'waived', 'ended')),
  CHECK (end_date >= start_date)
);

CREATE TABLE allergy (
  allergy_id    SERIAL PRIMARY KEY,
  name          VARCHAR(60) NOT NULL UNIQUE,
  family        VARCHAR(60)
);

-- Resolves the M:N "patient has allergy".
CREATE TABLE patient_allergy (
  patient_id    INT REFERENCES patient (patient_id) ON DELETE CASCADE,
  allergy_id    INT REFERENCES allergy (allergy_id),
  PRIMARY KEY (patient_id, allergy_id)
);

CREATE TABLE medicine (
  medicine_id       SERIAL PRIMARY KEY,
  brand_name        VARCHAR(120) NOT NULL,
  spoken_name       VARCHAR(120) NOT NULL,   -- the name in Arabic letters, for the voice
  active_ingredient VARCHAR(120),
  form              VARCHAR(30)
);

CREATE TABLE treatment (
  treatment_id  SERIAL PRIMARY KEY,
  patient_id    INT NOT NULL REFERENCES patient (patient_id) ON DELETE CASCADE,
  medicine_id   INT NOT NULL REFERENCES medicine (medicine_id),
  dose_amount   DECIMAL(4,2) NOT NULL CHECK (dose_amount > 0),
  unit          VARCHAR(12)  NOT NULL CHECK (unit IN ('pill', 'capsule', 'sachet', 'spoon', 'drop', 'puff', 'ml', 'injection')),
  food_rule     VARCHAR(8)   NOT NULL CHECK (food_rule IN ('before', 'after', 'with', 'empty', 'any')),
  start_date    DATE NOT NULL,
  duration_days INT CHECK (duration_days > 0),  -- NULL means long-term
  photo_uri     TEXT,
  voice_uri     TEXT
);
-- end_date is derived (start_date + duration_days - 1), so it is not stored.

-- Multivalued attribute "dose times" of a treatment.
CREATE TABLE dose_time (
  treatment_id  INT REFERENCES treatment (treatment_id) ON DELETE CASCADE,
  time          TIME,
  PRIMARY KEY (treatment_id, time)
);

-- Weak entity: a dose log only exists for a treatment.
CREATE TABLE dose_log (
  treatment_id  INT REFERENCES treatment (treatment_id) ON DELETE CASCADE,
  dose_date     DATE NOT NULL,
  dose_time     TIME NOT NULL,
  status        VARCHAR(7) NOT NULL CHECK (status IN ('taken', 'skipped')),
  confirmed_at  TIMESTAMPTZ,
  PRIMARY KEY (treatment_id, dose_date, dose_time)
);

CREATE TABLE leaflet_summary (
  summary_id    SERIAL PRIMARY KEY,
  medicine_id   INT NOT NULL REFERENCES medicine (medicine_id) ON DELETE CASCADE,
  language      CHAR(2) NOT NULL,
  purpose       TEXT,
  how_to_take   TEXT,
  confidence    VARCHAR(6) CHECK (confidence IN ('high', 'medium', 'low'))
);

-- Multivalued attributes "warnings", "side effects" and "stop and call" of a summary.
CREATE TABLE summary_point (
  summary_id    INT REFERENCES leaflet_summary (summary_id) ON DELETE CASCADE,
  position      INT,
  kind          VARCHAR(12) NOT NULL CHECK (kind IN ('warning', 'side_effect', 'stop_and_call')),
  text          TEXT NOT NULL,
  PRIMARY KEY (summary_id, position)
);

-- Lookups the pharmacy app makes often.
CREATE INDEX idx_treatment_patient   ON treatment (patient_id);
CREATE INDEX idx_subscription_pharm  ON subscription (pharmacy_id);
CREATE INDEX idx_dose_log_date       ON dose_log (dose_date);
