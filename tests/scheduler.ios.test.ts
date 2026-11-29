import './setup/ios';
import { test, equal, ok, runAll } from './harness';
import { scheduleScenario } from './scheduler-shared';

test('iPhone: stays under the 64 pending notifications limit', async () => ok((await scheduleScenario()).total <= 64, 'over 64 notifications'));
test('iPhone: keeps the soonest doses first', async () => {
  const { oneOff } = await scheduleScenario();
  equal(oneOff, [...oneOff].sort((a, b) => a - b), 'not in date order');
  ok(oneOff[0] - Date.now() < 24 * 3600 * 1000, 'the first alarm is not within the next day');
});

export default runAll;
