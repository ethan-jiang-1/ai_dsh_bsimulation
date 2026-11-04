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
const floor = { lines: 90, branches: 85, functions: 90 };

test('the parser keeps product records and ignores other files', () => {
  const parsed = parseLcov(lcov([
    record,
    { file: 'checks/a.mjs', lf: 1, lh: 1, brf: 1, brh: 1, fnf: 1, fnh: 1 },
  ]));
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].file, FILE);
});

test('a known file with low coverage is existing debt and passes', () => {
  const baseline = { branchFloor: 0, newFileFloor: floor, files: [FILE] };
  assert.deepEqual(coverageProblems([record], baseline, { productFiles: [FILE] }), []);
});

test('a new file below the floor fails', () => {
  const baseline = { branchFloor: 0, newFileFloor: { ...floor, lines: 95 }, files: [] };
  const errors = coverageProblems([record], baseline, { productFiles: [FILE] });
  assert.match(errors.join('\n'), /new file lines coverage 90% is below 95%/);
});

test('a new file at the floor passes', () => {
  const baseline = { branchFloor: 0, newFileFloor: { ...floor, branches: 80 }, files: [] };
  assert.deepEqual(coverageProblems([record], baseline, { productFiles: [FILE] }), []);
});

test('a known file with no coverage record fails', () => {
  const baseline = { branchFloor: 0, newFileFloor: floor, files: [FILE] };
  const errors = coverageProblems([], baseline, { productFiles: [FILE] });
  assert.match(errors.join('\n'), /baseline file has no coverage record/);
});

test('a stale baseline path fails', () => {
  const baseline = { branchFloor: 0, newFileFloor: floor, files: ['packages/bizsim-pack/src/lib/gone.mjs'] };
  const errors = coverageProblems([], baseline, { productFiles: [] });
  assert.match(errors.join('\n'), /baseline entry is not a product file/);
});

test('total branch coverage below the floor fails', () => {
  const baseline = { branchFloor: 90, newFileFloor: floor, files: [FILE] };
  const errors = coverageProblems([record], baseline, { productFiles: [FILE] });
  assert.match(errors.join('\n'), /total branch coverage 80% is below floor 90%/);
});

test('update writes a sorted path list and preserves the floors', () => {
  const baseline = baselineFrom([FILE, 'packages/bizsim-pack/src/lib/b.mjs', FILE], { branchFloor: 86 });
  assert.equal(baseline.branchFloor, 86);
  assert.deepEqual(baseline.files, [FILE, 'packages/bizsim-pack/src/lib/b.mjs']);
});
