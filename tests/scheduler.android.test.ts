import './setup/android';
import { test, equal, ok, runAll } from './harness';
import { scheduleScenario } from './scheduler-shared';

test('Android: long-term medicine gets one daily repeating alarm', async () => equal((await scheduleScenario()).daily, 1));
test('Android: every remaining dose of a short course gets its own alarm', async () => {
  const r = await scheduleScenario();
  ok(r.oneOff.length >= 57 && r.oneOff.length <= 60, `expected 57 to 60 one-off alarms, got ${r.oneOff.length}`);
});

export default runAll;
