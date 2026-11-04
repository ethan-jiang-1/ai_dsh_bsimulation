import test from 'node:test';
import assert from 'node:assert/strict';
import {
  baselineFrom,
  coverageProblems,
  parseLcov,
} from '../../checks/quality/coverage-gate.mjs';

function lcov(entries) {
  return entries.map((entry) => [
    `SF:${entry.file}`,
    `LF:${entry.lf}`,
    `LH:${entry.lh}`,
    `BRF:${entry.brf}`,
    `BRH:${entry.brh}`,
    `FNF:${entry.fnf}`,
    `FNH:${entry.fnh}`,
    'end_of_record',
  ].join('\n')).join('\n');
}

const FILE = 'packages/bizsim-pack/src/lib/a.mjs';
const record = { file: FILE, lf: 10, lh: 9, brf: 10, brh: 8, fnf: 5, fnh: 5 };

test('the parser keeps product records and ignores other files', () => {
  const parsed = parseLcov(lcov([
    record,
    { file: 'checks/a.mjs', lf: 1, lh: 1, brf: 1, brh: 1, fnf: 1, fnh: 1 },
  ]));
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].file, FILE);
});

test('a file at its baseline passes', () => {
  const baseline = { tolerance: 1, files: { [FILE]: { lines: 90, branches: 80, functions: 100 } } };
  assert.deepEqual(coverageProblems([record], baseline), { errors: [], warnings: [] });
});

test('a file below its baseline is an advisory, not a hard failure', () => {
  const baseline = { tolerance: 0.5, files: { [FILE]: { lines: 95, branches: 90, functions: 100 } } };
  const { errors, warnings } = coverageProblems([record], baseline);
  assert.deepEqual(errors, []);
  assert.match(warnings.join('\n'), /lines coverage 90% is below baseline 95%/);
  assert.match(warnings.join('\n'), /branches coverage 80% is below baseline 90%/);
});

test('a new file below the new-file floor fails', () => {
  const baseline = { tolerance: 1, newFileFloor: { lines: 95, branches: 85, functions: 100 }, files: {} };
  const { errors } = coverageProblems([record], baseline);
  assert.match(errors.join('\n'), /new file lines coverage 90% is below 95%/);
});

test('a stale baseline entry fails', () => {
  const baseline = {
    tolerance: 1,
    files: {
      [FILE]: { lines: 90, branches: 80, functions: 100 },
      'packages/bizsim-pack/src/lib/gone.mjs': { lines: 90 },
    },
  };
  const { errors } = coverageProblems([record], baseline);
  assert.match(errors.join('\n'), /baseline entry has no coverage record/);
});

test('update records the current metrics for every product file', () => {
  const baseline = baselineFrom([record], { tolerance: 2 });
  assert.equal(baseline.tolerance, 2);
  assert.deepEqual(baseline.files[FILE], { lines: 90, branches: 80, functions: 100 });
});

test('a product file with no coverage record fails as a new file', () => {
  const missing = 'packages/bizsim-pack/src/lib/never-imported.mjs';
  const { errors } = coverageProblems([record], { files: {} }, { productFiles: [FILE, missing] });
  assert.match(errors.join('\n'), new RegExp(`${missing}: new file lines coverage 0%`));
});

test('total branch coverage below the baseline floor fails', () => {
  const baseline = { branchFloor: 90, files: { [FILE]: { lines: 90, branches: 80, functions: 100 } } };
  const { errors } = coverageProblems([record], baseline);
  assert.match(errors.join('\n'), /total branch coverage 80% is below floor 90%/);
});
