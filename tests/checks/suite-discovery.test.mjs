import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../helpers/run.mjs';

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const command = String(pkg.scripts.test ?? '');

/** The five `tests/**` globs the suite is built from, as regexes. */
function suiteGlobs() {
  return command
    .match(/tests\/[^\s]+\.test\.mjs/g)
    ?.map((glob) => new RegExp(`^${glob.replace(/[.]/g, '\\.').replace(/\*/g, '[^/]+')}$`)) ?? [];
}

function suiteFiles(dir = path.join(ROOT, 'tests'), out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) suiteFiles(full, out);
    else if (entry.name.endsWith('.test.mjs')) out.push(path.relative(ROOT, full));
  }
  return out;
}

test('every suite file is matched by a glob pnpm test actually runs', () => {
  const globs = suiteGlobs();
  assert.ok(globs.length >= 5, `the test script lists fewer globs than expected: ${command}`);
  const files = suiteFiles();
  assert.ok(files.length > 100, 'the suite walk found far fewer files than expected');

  const orphan = files.filter((file) => !globs.some((glob) => glob.test(file)));
  assert.deepEqual(
    orphan,
    [],
    `these suites exist but no pnpm test glob reaches them: ${orphan.join(', ')}`,
  );
});

test('the suite command has not drifted to a single directory', () => {
  const dirs = new Set(suiteFiles().map((file) => file.split('/')[1]));
  const covered = new Set(
    suiteGlobs().map((glob) => glob.source.replace(/^\^tests\\\//, '').split('\\/')[0]),
  );
  const missing = [...dirs].filter((dir) => !covered.has(dir));
  assert.deepEqual(missing, [], `tests/${missing.join(', tests/')} is not reached by the test script`);
});
