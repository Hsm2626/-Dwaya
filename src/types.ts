export type Lang = 'dj' | 'ar' | 'fr' | 'en';

export type FoodRel = 'before' | 'after' | 'with' | 'empty' | 'any';

export type UnitId = 'pill' | 'capsule' | 'sachet' | 'spoon' | 'drop' | 'puff' | 'ml' | 'injection';

/** Result of F1: the short, patient-friendly summary of a medicine leaflet. */
export interface MedInfo {
  name: string;
  spokenName?: string;
  activeIngredients: string[];
  purpose: string;
  howToTake: string;
  warnings: string[];
  sideEffects: string[];
  stopAndCall: string[];
  allergyAlert: { risk: boolean; reason: string } | null;
  spokenSummary: string;
  confidence: 'high' | 'medium' | 'low';
  lang: Lang;
  source: 'ai' | 'example';
  createdAt: string;
  suggested?: {
    doseAmount?: number | null;
    unit?: UnitId | null;
    timesPerDay?: number | null;
    food?: FoodRel | null;
  };
}

export interface Medication {
  id: string;
  /** Name as printed on the box, e.g. "Doliprane 1000 mg". */
  name: string;
  /** Name in Arabic letters so the Arabic voice can pronounce it, e.g. "دوليبران". */
  spokenName: string;
  doseAmount: number;
  unit: UnitId;
  food: FoodRel;
  /** Dose times, "HH:MM" 24h. */
  times: string[];
  /** "YYYY-MM-DD" */
  startDate: string;
  /** null means the treatment has no end date (chronic). */
  durationDays: number | null;
  color: string;
  photoUri?: string;
  /** Optional reminder recorded by a family member or the pharmacist, played instead of the robot voice. */
  voiceUri?: string;
  note?: string;
  info?: MedInfo;
  createdAt: string;
}

export type DoseStatus = 'taken' | 'skipped';

export interface DoseLog {
  status: DoseStatus;
  at: string;
}

/** logs[dateKey][slot][medId] */
export type Logs = Record<string, Record<string, Record<string, DoseLog>>>;

export interface Settings {
  lang: Lang;
  setupDone: boolean;
  patientName: string;
  allergies: string[];
  otherAllergies: string;
  pharmacyName: string;
  pharmacyPhone: string;
  pharmacyOpen: string;
  pharmacyClose: string;
  ambulanceNumber: string;
  pin: string;
  speechRate: number;
  repeatVoice: boolean;
  aiModel: string;
  subscriptionUntil: string;
  /** Family safety net: a relative gets an SMS when a dose is not confirmed in time. */
  familyName: string;
  familyPhone: string;
  familyAlerts: boolean;
  familyAfterMin: number;
}

/** Visual fingerprint of one photo of a medicine box (see src/lib/fingerprint.ts). */
export interface Fingerprint {
  /** 64-bit difference hash of the grey image, as 16 hex characters. */
  dhash: string;
  /** Colour histogram: 24 colour bins (12 hues x dark/bright) + 3 grey bins, sums to 1. */
  hist: number[];
}
