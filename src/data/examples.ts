import { dateKey } from '../lib/dates';
import type { Lang, MedInfo, Medication } from '../types';

/**
 * Example leaflet summary shown when no AI key is set ("See an example").
 * Content follows the standard French leaflet for paracetamol 1000 mg tablets (adults over 50 kg).
 * It is clearly labelled as an example in the app.
 */
const DOLIPRANE: Record<Lang, Omit<MedInfo, 'lang' | 'source' | 'createdAt' | 'name' | 'spokenName' | 'activeIngredients' | 'confidence' | 'suggested' | 'allergyAlert'>> = {
  dj: {
    purpose: 'كيصلح للوجع والسخانة.',
    howToTake: 'حبة وحدة كل مرة، وخلي على الأقل 4 سوايع بين حبة وحبة. ما تفوتش 3 حبات فالنهار، غير إلا قال ليك الطبيب.',
    warnings: ['ما تشربوش مع دوا آخر فيه الباراسيتامول', 'رد بالك إلا كانت عندك مشاكل فالكبدة ولا كتشرب الشراب', 'إلا كان الوزن ديالك تحت 50 كيلو، سول الفرماسيان'],
    sideEffects: ['نادرا: حبوب فالجلد ولا حكة', 'نادرا بزاف: تبديل فالدم'],
    stopAndCall: ['إلا طلعو ليك حبوب، ولا تنفخ ليك وجهك ولا صعاب عليك التنفس، حبس وعيط 141', 'إلا شربتي بزاف، عيط دغيا حتى إلا كنتي لاباس'],
    spokenSummary: 'هاد الدوا كيصلح للوجع والسخانة. خود حبة وحدة كل مرة، وخلي أربعة د السوايع بين حبة وحبة. ما تشربوش مع دوا آخر فيه الباراسيتامول. إلا طلعو ليك حبوب ولا صعاب عليك التنفس، حبس الدوا وعيط للإسعاف.',
  },
  ar: {
    purpose: 'يُستعمل لتخفيف الألم وخفض الحرارة.',
    howToTake: 'قرص واحد في كل مرة، مع ترك 4 ساعات على الأقل بين الجرعتين. لا تتجاوز 3 أقراص في اليوم إلا بإذن الطبيب.',
    warnings: ['لا تتناوله مع دواء آخر يحتوي على الباراسيتامول', 'احذر في حالة أمراض الكبد أو شرب الكحول', 'إذا كان وزنك أقل من 50 كيلوغراما فاستشر الصيدلي'],
    sideEffects: ['نادرا: طفح جلدي أو حكة', 'نادرا جدا: تغيرات في الدم'],
    stopAndCall: ['عند ظهور طفح أو تورم الوجه أو صعوبة التنفس أوقفه واتصل بالرقم 141', 'إذا تناولت جرعة زائدة فاتصل فورا حتى لو شعرت بأنك بخير'],
    spokenSummary: 'هذا الدواء لتخفيف الألم وخفض الحرارة. تناول قرصا واحدا في كل مرة، واترك أربع ساعات بين الجرعتين. لا تتناوله مع دواء آخر يحتوي على الباراسيتامول. إذا ظهر طفح جلدي أو صعوبة في التنفس فأوقفه واتصل بالإسعاف.',
  },
  fr: {
    purpose: 'Contre la douleur et la fièvre.',
    howToTake: "1 comprimé par prise, avec au moins 4 heures entre deux prises. Ne pas dépasser 3 comprimés par jour sans avis médical.",
    warnings: ['Ne pas associer à un autre médicament contenant du paracétamol', "Prudence en cas de maladie du foie ou de consommation d'alcool", 'Si vous pesez moins de 50 kg, demandez au pharmacien'],
    sideEffects: ['Rare : éruption cutanée ou démangeaisons', 'Très rare : anomalies de la formule sanguine'],
    stopAndCall: ['Éruption, gonflement du visage ou gêne respiratoire : arrêtez et appelez le 141', 'Surdosage : appelez immédiatement, même si vous vous sentez bien'],
    spokenSummary: "Ce médicament soulage la douleur et la fièvre. Prenez un comprimé par prise, avec au moins quatre heures entre deux prises. Ne le prenez pas avec un autre médicament contenant du paracétamol. En cas de boutons ou de gêne pour respirer, arrêtez et appelez les secours.",
  },
  en: {
    purpose: 'For pain and fever.',
    howToTake: 'One tablet per dose, at least 4 hours apart. No more than 3 tablets a day unless a doctor says so.',
    warnings: ['Do not take with another medicine that contains paracetamol', 'Take care if you have liver disease or drink alcohol', 'If you weigh under 50 kg, ask the pharmacist'],
    sideEffects: ['Rare: skin rash or itching', 'Very rare: changes in blood counts'],
    stopAndCall: ['Rash, swollen face or trouble breathing: stop and call 141', 'If you took too much, call right away even if you feel fine'],
    spokenSummary: 'This medicine is for pain and fever. Take one tablet each time, at least four hours apart. Do not take it with another medicine that contains paracetamol. If you get a rash or trouble breathing, stop and call for help.',
  },
};

export function exampleInfo(lang: Lang): MedInfo {
  return {
    ...DOLIPRANE[lang],
    name: 'Doliprane 1000 mg',
    spokenName: 'دوليبران',
    activeIngredients: ['paracétamol'],
    allergyAlert: null,
    confidence: 'high',
    lang,
    source: 'example',
    createdAt: new Date().toISOString(),
    suggested: { doseAmount: 1, unit: 'pill', timesPerDay: 3, food: 'any' },
  };
}

const uid = () => Math.random().toString(36).slice(2, 10);

export function demoMeds(lang: Lang): Medication[] {
  const today = dateKey();
  const now = new Date().toISOString();
  return [
    {
      id: uid(),
      name: 'Doliprane 1000 mg',
      spokenName: 'دوليبران',
      doseAmount: 1,
      unit: 'pill',
      food: 'after',
      times: ['08:00', '14:00', '20:00'],
      startDate: today,
      durationDays: 5,
      color: '#F8FAFC',
      info: exampleInfo(lang),
      createdAt: now,
    },
    {
      id: uid(),
      name: 'Glucophage 850 mg',
      spokenName: 'غلوكوفاج',
      doseAmount: 1,
      unit: 'pill',
      food: 'with',
      times: ['08:00', '20:00'],
      startDate: today,
      durationDays: null,
      color: '#60A5FA',
      createdAt: now,
    },
    {
      id: uid(),
      name: 'Amlor 5 mg',
      spokenName: 'أملور',
      doseAmount: 1,
      unit: 'capsule',
      food: 'any',
      times: ['08:00'],
      startDate: today,
      durationDays: null,
      color: '#FACC15',
      createdAt: now,
    },
  ];
}
