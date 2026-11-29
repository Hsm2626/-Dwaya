// Runs every tests/*.test.ts file: bundles it with esbuild (React Native modules are
// replaced by small stubs), runs it in Node and prints a summary. Exit code 1 on failure.
import { build } from 'esbuild';
import { readdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const stub = (f) => join(here, 'stubs', f);
const alias = {
  'react-native': stub('react-native.js'),
  '@react-native-async-storage/async-storage': stub('async-storage.js'),
  'expo-secure-store': stub('secure-store.js'),
  'expo-notifications': stub('notifications.js'),
  'expo-constants': stub('constants.js'),
  'expo-sqlite': stub('expo-sqlite.js'),
  'expo-image-manipulator': stub('image-manipulator.js'),
  'expo-file-system': stub('file-system.js'),
  expo: stub('expo.js'),
};
// The database tests use Node's built-in SQLite (Node 22+). Before Node 22.13 it needs a flag.
let nodeArgs = [];
try {
  await import('node:sqlite');
} catch {
  nodeArgs = ['--experimental-sqlite'];
}
const files = readdirSync(here).filter((f) => f.endsWith('.test.ts')).sort();
const out = mkdtempSync(join(tmpdir(), 'dwaya-tests-'));
let passed = 0;
let failed = 0;

for (const f of files) {
  console.log(`\n  ${f}`);
  const entry = `import run from './${f}'; run().then((r) => { console.log('__RESULT__' + JSON.stringify(r)); });`;
  const bundle = join(out, f.replace('.ts', '.cjs'));
  await build({ stdin: { contents: entry, resolveDir: here, loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', outfile: bundle, alias, logLevel: 'error' });
  const p = spawnSync(process.execPath, [...nodeArgs, bundle], { encoding: 'utf8', env: { ...process.env, TZ: 'Africa/Casablanca', NODE_NO_WARNINGS: '1' } });
  const lines = (p.stdout || '').replace(/\s+$/, '').split('\n');
  const last = lines.pop() || '';
  console.log(lines.join('\n'));
  if (p.status !== 0 || !last.startsWith('__RESULT__')) {
    failed++;
    console.log(`    FAIL  could not run ${f}\n${p.stderr}`);
    continue;
  }
  const r = JSON.parse(last.slice('__RESULT__'.length));
  passed += r.passed;
  failed += r.failed;
}
rmSync(out, { recursive: true, force: true });
console.log(`\n  ${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
