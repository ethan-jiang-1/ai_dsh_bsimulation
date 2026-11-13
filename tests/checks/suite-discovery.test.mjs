import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../helpers/paths.mjs';
import {
  LANES,
  assignLane,
  discover,
  laneViolations,
  misdeclaration,
  skippedByFile,
} from '../../checks/test/lanes.mjs';

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

test('the suffix grammar assigns each file to exactly one lane', () => {
  assert.equal(assignLane('tests/lib/state/run.proc.test.mjs').lane?.id, 'proc');
  assert.equal(assignLane('tests/lib/state/run.test.mjs').lane?.id, 'unit');
  assert.equal(assignLane('tests/checks/gates.test.mjs').lane?.id, 'checks');
  // The path-owned checks lane wins even when the suffix says proc: those suites
  // test the gates themselves and never join the cheap lane.
  assert.equal(assignLane('tests/checks/gates.proc.test.mjs').lane?.id, 'checks');
  assert.equal(assignLane('tests/README.md').orphan, true);
});

test('a unit-lane suite that spawns is a misdeclaration, in code or through a helper', () => {
  assert.equal(misdeclaration('tests/lib/a.test.mjs', "import { spawnSync } from 'node:child_process'"), 'imports child_process');
  assert.equal(misdeclaration('tests/lib/a.test.mjs', 'const r = bsim(["--help"])'), 'calls bsim()');
  assert.equal(misdeclaration('tests/lib/a.test.mjs', 'advanceViaCli(dir, ["framed"])'), 'calls advanceViaCli()');
  // Comments are stripped: quoting the pattern is not spawning.
  assert.equal(misdeclaration('tests/lib/a.test.mjs', '// spawnSync("node")'), null);
  // The proc lane exists precisely for this; the same body is legal there.
  assert.equal(misdeclaration('tests/lib/a.proc.test.mjs', "import { spawnSync } from 'node:child_process'"), null);
});

test('every suite file lands in a lane, and no unit suite spawns', () => {
  const { files, orphans, ambiguous } = discover(ROOT);
  assert.deepEqual(orphans, [], `these suites match no lane: ${orphans.join(', ')}`);
  assert.deepEqual(ambiguous, [], `these suites match more than one lane: ${JSON.stringify(ambiguous)}`);
  assert.ok(files.length > 100, 'the lane walk found far fewer files than expected');
  assert.deepEqual(laneViolations(ROOT), [], 'a unit-lane suite spawns; rename it to *.proc.test.mjs');
});

test('every lane has a command, and the entry lane declares its empty owner', () => {
  for (const id of LANES.map((lane) => lane.id)) {
    const script = pkg.scripts?.[`test:${id}`];
    assert.equal(typeof script, 'string', `package.json has no test:${id}`);
    assert.match(script, new RegExp(`--lane ${id}`), `test:${id} must select its lane through the runner`);
  }
  assert.match(String(pkg.scripts?.test), /checks\/test\/run\.mjs --all/);
  const entry = LANES.find((lane) => lane.id === 'entry');
  assert.equal(entry.emptyOk, true);
  assert.ok(entry.emptyOwner, 'an empty lane must name its owner');
});

test('a skipped case is visible: the JUnit skip counter names the file', () => {
  const xml = '<testsuites><testsuite name="tests/lib/a.test.mjs"><testcase name="x" classname="tests/lib/a.test.mjs" time="0.1"><skipped/></testcase><testcase name="y" classname="tests/lib/a.test.mjs" time="0.1"/></testsuite></testsuites>';
  assert.deepEqual([...skippedByFile(xml)], [['tests/lib/a.test.mjs', 1]]);
});
