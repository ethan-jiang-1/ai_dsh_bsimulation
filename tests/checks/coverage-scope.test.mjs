import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../helpers/run.mjs';

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const command = String(pkg.scripts['test:coverage'] ?? '');

test('the coverage floor measures the shipped pack, not the test corpus', () => {
  assert.match(
    command,
    /--test-coverage-include='packages\/bizsim-pack\/\*\*'/,
    'test:coverage must scope instrumentation to the product package; an unscoped run counts the test files and inflates the number',
  );
  assert.doesNotMatch(
    command,
    /--test-coverage-include='tests\//,
    'the test corpus must never be the measured surface',
  );
});

test('the floor keeps all three thresholds', () => {
  assert.match(command, /--test-coverage-lines=90/);
  assert.match(command, /--test-coverage-branches=85/);
  assert.match(command, /--test-coverage-functions=90/);
});

test('the tests README states the scope and the client limit', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'tests/README.md'), 'utf8');
  assert.match(readme, /packages\/bizsim-pack/, 'the README must name the measured scope');
  assert.match(readme, /client/, 'the README must name the uninstrumented client half');
});
