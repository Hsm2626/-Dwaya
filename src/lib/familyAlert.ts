/**
 * Family safety net: when a dose is not confirmed within the chosen delay, a relative gets an SMS.
 *
 * Runs from two places: every 30 seconds while the app is open, and from an Android background task
 * (about every 15 minutes, decided by the system). The database decides everything:
 *   - which dose times are overdue: SQL over treatment, dose_time and dose_log (repo.pendingFamilyAlerts);
 *   - that each dose time is reported only once: the UNIQUE (dose_date, dose_time) constraint on
 *     family_alert. We insert the row first ("claim"), then send; if sending fails we delete it again.
 */
import { getDb, serial } from '../db/connection';
import * as repo from '../db/repo';
import { translate } from '../i18n/translate';
import type { Lang } from '../types';
import { cleanNumber } from './phone';
import { canSendDirectly, openSmsComposer, sendSmsDirect, smsPermissionGranted } from './sms';

export function familyMessage(lang: Lang, patientName: string, slot: string, medicines: string): string {
  const name = patientName.trim() || translate(lang, 'familyPatientFallback');
  return translate(lang, 'familySms', { name, time: slot, meds: medicines });
}

export interface FamilyCheckResult {
  sent: number;
  pending: number;
}

/**
 * @param foreground true when the app is open: without direct SMS, the SMS app can then be opened
 * with the message ready. In the background, only direct SMS is possible.
 */
export async function checkFamilyAlerts({ now = new Date(), foreground = false } = {}): Promise<FamilyCheckResult> {
  const db = await getDb();
  const ctx = await repo.familyAlertContext(db);
  if (!ctx || ctx.enabled !== 1 || ctx.setup_done !== 1 || !cleanNumber(ctx.phone)) return { sent: 0, pending: 0 };

  const direct = canSendDirectly() && (await smsPermissionGranted());

  // Read and claim inside the write queue: a dose answered a moment ago is already saved,
  // so we never warn the family about a dose that was just taken.
  const { pending, claimed } = await serial(async () => {
    const found = await repo.pendingFamilyAlerts(db, now, ctx.alert_after_min);
    const mine: repo.PendingAlert[] = [];
    if (direct || foreground) {
      for (const alert of found) {
        if (await repo.claimFamilyAlert(db, alert, direct ? 'sms' : 'composer', now.toISOString())) mine.push(alert);
        if (!direct && mine.length) break; // the SMS app can only show one message at a time
      }
    }
    return { pending: found.length, claimed: mine };
  });

  let sent = 0;
  for (const alert of claimed) {
    const message = familyMessage(ctx.language, ctx.patient_name, alert.slot, alert.medicines);
    try {
      if (direct) await sendSmsDirect(ctx.phone, message);
      else await openSmsComposer(ctx.phone, message);
      sent++;
    } catch (e) {
      console.warn('family sms', e);
      await serial(() => repo.releaseFamilyAlert(db, alert));
    }
  }
  return { sent, pending };
}

/** Settings button: proves the number and the SMS permission work, without waiting for a missed dose. */
export async function sendTestFamilySms(lang: Lang, patientName: string, phone: string): Promise<'sms' | 'composer'> {
  const message = translate(lang, 'familyTestSms', { name: patientName.trim() || translate(lang, 'familyPatientFallback') });
  if (canSendDirectly() && (await smsPermissionGranted())) {
    await sendSmsDirect(phone, message);
    return 'sms';
  }
  await openSmsComposer(phone, message);
  return 'composer';
}
