import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../helpers/paths.mjs';

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const command = String(pkg.scripts['test:coverage'] ?? '');
// The coverage flags moved out of package.json into the one test runner; this
// test follows the flags to their new home instead of asserting a command string.
const runner = fs.readFileSync(path.join(ROOT, 'checks/test/run.mjs'), 'utf8');

test('the coverage command delegates to the test runner', () => {
  assert.match(command, /checks\/test\/run\.mjs --all --coverage/, 'test:coverage must run every lane through the runner');
});

test('the coverage floor measures the shipped pack, not the test corpus', () => {
  assert.match(
    runner,
    /--test-coverage-include=packages\/bizsim-pack\/\*\*/,
    'test:coverage must scope instrumentation to the product package; an unscoped run counts the test files and inflates the number',
  );
  assert.doesNotMatch(
    runner,
    /--test-coverage-include=tests\//,
    'the test corpus must never be the measured surface',
  );
  assert.match(
    runner,
    /--test-coverage-exclude=packages\/bizsim-pack\/client\/\*\*/,
    'the generated client bundle must remain excluded from instrumentation',
  );
  assert.match(
    runner,
    /--test-coverage-include=packages\/bizsim-pack\/src\/client\/\*\*/,
    'test:coverage:client must instrument the client modules',
  );
  assert.match(String(pkg.scripts['test:coverage:client'] ?? ''), /--coverage --client/);
});

test('the floor keeps all three thresholds', () => {
  assert.match(runner, /--test-coverage-lines=90/);
  assert.match(runner, /--test-coverage-branches=80/);
  assert.match(runner, /--test-coverage-functions=90/);
});

test('the precise branch ratchets live in the baseline, not a decimal Node threshold', () => {
  // Node truncates decimal thresholds and aggregates across scopes; the gate owns 85.5 (host) and 66 (client).
  const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, 'checks/quality/coverage-baseline.json'), 'utf8'));
  assert.equal(baseline.branchFloor, 85.5);
  assert.equal(baseline.clientBranchFloor, 66);
});

test('the per-file coverage gate runs both host and client scopes after a single coverage run', () => {
  const post = String(pkg.scripts['posttest:coverage'] ?? '');
  assert.match(post, /checks\/verify\/coverage\.mjs/, 'a coverage run must end with the host baseline check');
  assert.match(post, /checks\/verify\/coverage\.mjs --client --lcov runtime\/reports\/test\/lcov\.info/, 'a single coverage pass must also enforce the client baseline');
  assert.match(runner, /runtime\/reports\/test\/lcov\.info/, 'coverage must emit the lcov the gate reads');
});

test('the tests README states the scope and the client limit', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'tests/README.md'), 'utf8');
  assert.match(readme, /packages\/bizsim-pack/, 'the README must name the measured scope');
  assert.match(readme, /client/, 'the README must name the uninstrumented client half');
});

test('the tests README describes the client limit, and does not claim the opposite', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'tests/README.md'), 'utf8');
  // The old assertion was `/client/`, which is satisfied by the sentence "the
  // client is fully covered". A guard that cannot fail on the wrong claim is not
  // a guard: require the negative statement and the concrete file.
  assert.match(
    readme,
    /client\.js`[\s\S]{0,120}?(not|never)[\s\S]{0,40}?instrumented/i,
    'tests/README must state that the client bundle is NOT instrumented, and name the file',
  );
  assert.doesNotMatch(
    readme,
    /client\.js`[\s\S]{0,80}?is (fully )?covered/i,
    'tests/README must never claim the client is covered; it is loaded as text and never enters the report',
  );
});

test('the floor numbers live in the runner and nowhere else', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'tests/README.md'), 'utf8');
  // "measured ~85.1 against a floor of 85" was a second copy of a fact that
  // changes whenever a test lands. The value belongs to the command.
  assert.doesNotMatch(
    readme,
    /floor of \d/,
    'tests/README restates a coverage floor; point at the runner and `pnpm test:coverage` instead',
  );
  assert.doesNotMatch(
    String(pkg.scripts['test:coverage'] ?? ''),
    /--test-coverage-lines/,
    'the thresholds belong to the runner; package.json keeps only the entry',
  );
});
