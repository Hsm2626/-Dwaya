/**
 * A very small test harness. Each test file registers tests with `test()`,
 * and tests/run.mjs bundles the file, runs it in Node and collects the results.
 */
type TestFn = () => void | Promise<void>;
const tests: { name: string; fn: TestFn }[] = [];

export function test(name: string, fn: TestFn) {
  tests.push({ name, fn });
}

export function equal(actual: unknown, expected: unknown, what = 'values differ') {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${what}\n      expected ${e}\n      got      ${a}`);
}

export function ok(condition: unknown, what: string) {
  if (!condition) throw new Error(what);
}

export async function runAll(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      passed++;
      console.log(`    ok    ${t.name}`);
    } catch (e) {
      failed++;
      console.log(`    FAIL  ${t.name}\n      ${(e as Error).message}`);
    }
  }
  return { passed, failed };
}
