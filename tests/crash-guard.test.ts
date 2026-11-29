// Crash guard: safe mode after a crashed start, backfill switched off after a crash during it,
// and fatal JavaScript errors saved for the next start.
import './setup/error-utils';
import { beginBoot, clearLastError, enterBackfill, markBootOk, readLastError } from '../src/lib/crashGuard';
import { equal, ok, runAll, test } from './harness';

const g = globalThis as unknown as { ErrorUtils: { getGlobalHandler(): (e: unknown, f?: boolean) => void }; __ERROR_CALLS: unknown[] };

test('a normal start, then a start after a clean one: no safe mode', async () => {
  equal((await beginBoot()).previousCrashed, false, 'first start ever');
  await markBootOk();
  equal((await beginBoot()).previousCrashed, false, 'after a clean start');
});

test('a start that never reached "ok" puts the next start in safe mode', async () => {
  // the previous beginBoot() left the stage at "starting" (as if the app died)
  const b = await beginBoot();
  equal([b.previousCrashed, b.backfillDisabled], [true, false], 'safe mode, backfill still allowed');
  await markBootOk();
});

test('a crash during the photo backfill switches the backfill off for good', async () => {
  await beginBoot();
  await enterBackfill(); // the app dies here
  const b = await beginBoot();
  equal([b.previousCrashed, b.backfillDisabled], [true, true], 'after the crash');
  await markBootOk();
  equal((await beginBoot()).backfillDisabled, true, 'still off on later starts');
});

test('a fatal JavaScript error is saved before the app closes, and shown on the next start', () => {
  clearLastError();
  const err = new TypeError('Cannot read property x of undefined');
  g.ErrorUtils.getGlobalHandler()(err, true);
  const saved = readLastError() ?? '';
  ok(saved.includes('TypeError: Cannot read property x of undefined'), 'message saved');
  equal(g.__ERROR_CALLS.at(-1), err, 'React Native still receives the error');
  clearLastError();
  equal(readLastError(), null, 'cleared after being shown');
});

test('a non-fatal error is not saved', () => {
  g.ErrorUtils.getGlobalHandler()(new Error('warning only'), false);
  equal(readLastError(), null, 'nothing saved');
});

export default runAll;
