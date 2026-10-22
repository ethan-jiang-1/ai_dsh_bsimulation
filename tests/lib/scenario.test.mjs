import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGate } from '../../packages/bizsim-pack/src/lib/check.mjs';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';
import { BP } from '../helpers/paths.mjs';
import { writeBasis } from '../helpers/run.mjs';

const bp = BP;
const FILLED = `# Scenarios

## Driver Tree

| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |
|---|---|---|---|---|---|---|
| D1 | D2 x 10 | B-001, B-002 | 100 | EUR | month 1-12 | none |

## Derived Metrics

| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |
|---|---|---|---|---|---|---|
| M1 | cash / burn | calc.runway.v1 | B-001 | 1 | months | month 1-12 |

## Scenario Matrix

| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |
|---|---|---|---|---|---|---|---|
| base | plan as written | D1 | 100 | none | cash < 0 | founder |  |
| upside | expansion | D1 | 120 | seats | 12 seats measured | founder |  |

## Notes
`;

function freshRun() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-scenario-'));
  const runDir = path.join(root, 'run');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  writeBasis(runDir);
  return runDir;
}

const MODEL = {
  schema_version: 1,
  drivers: [],
  scenarios: [],
  derived: [{
    metric_id: 'M1',
    formula_ref: 'calc.runway.v1',
    inputs: { cash: 'B-001', monthly_burn: 'B-001' },
    output: 1,
    unit: 'months',
    time_scope: 'month 1-12',
  }],
};

function write(runDir, text, model = MODEL) {
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), text, 'utf8');
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), `${JSON.stringify(model, null, 2)}\n`, 'utf8');
}

test('blank scenario template fails', () => {
  const result = runGate(freshRun(), 'scenario');
  assert.equal(result.ok, false);
});

test('filled driver tree and scenario matrix pass', () => {
  const runDir = freshRun();
  write(runDir, FILLED);
  const result = runGate(runDir, 'scenario');
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('driver without a formula fails', () => {
  const runDir = freshRun();
  write(runDir, FILLED.replace('| D1 | D2 x 10 |', '| D1 |  |'));
  const result = runGate(runDir, 'scenario');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /formula/);
});

test('driver without a B-* reference fails', () => {
  const runDir = freshRun();
  write(runDir, FILLED.replace('B-001, B-002', 'no basis'));
  const result = runGate(runDir, 'scenario');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /basis ref/);
});

test('scenario without a trigger fails', () => {
  const runDir = freshRun();
  write(runDir, FILLED.replace('| cash < 0 | founder |', '|  | founder |'));
  const result = runGate(runDir, 'scenario');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /trigger/);
});

test('scenario without a human owner fails', () => {
  const runDir = freshRun();
  write(runDir, FILLED.replace('| 12 seats measured | founder |', '| 12 seats measured |  |'));
  const result = runGate(runDir, 'scenario');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /human_owner/);
});

test('scenario matrix needs a base, or a base-only reason', () => {
  const runDir = freshRun();
  write(runDir, FILLED.replace('| base | plan as written | D1 | 100 | none | cash < 0 | founder |  |\n', ''));
  const noBase = runGate(runDir, 'scenario');
  assert.equal(noBase.ok, false);
  assert.match(noBase.errors.join('; '), /base/);

  const baseOnly = FILLED.replace('| upside | expansion | D1 | 120 | seats | 12 seats measured | founder |  |\n', '');
  write(runDir, baseOnly);
  const noReason = runGate(runDir, 'scenario');
  assert.equal(noReason.ok, false);
  assert.match(noReason.errors.join('; '), /no_alternative_reason/);

  write(runDir, baseOnly.replace('| founder |  |', '| founder | no decision-relevant alternative |'));
  const withReason = runGate(runDir, 'scenario');
  assert.equal(withReason.ok, true, withReason.errors.join('; '));
});

test('derived metrics need a formula and a B-* input', () => {
  const runDir = freshRun();
  const noTable = `${FILLED.split('## Derived Metrics')[0]}## Scenario Matrix${FILLED.split('## Scenario Matrix')[1]}`;
  write(runDir, noTable);
  const missing = runGate(runDir, 'scenario');
  assert.equal(missing.ok, false);
  assert.match(missing.errors.join('; '), /Derived Metrics/);

  write(runDir, FILLED.replace('| M1 | cash / burn | calc.runway.v1 | B-001 | 1 | months | month 1-12 |', '| M1 |  | calc.runway.v1 | B-001 | 1 | months | month 1-12 |'));
  const noFormula = runGate(runDir, 'scenario');
  assert.equal(noFormula.ok, false);
  assert.match(noFormula.errors.join('; '), /formula/);

  write(runDir, FILLED.replace('| M1 | cash / burn | calc.runway.v1 | B-001 | 1 | months | month 1-12 |', '| M1 | cash / burn | calc.runway.v1 |  | 1 | months | month 1-12 |'));
  const noRef = runGate(runDir, 'scenario');
  assert.equal(noRef.ok, false);
  assert.match(noRef.errors.join('; '), /input_basis_refs|B-\* input/);
});

test('an unknown formula_ref fails', () => {
  const runDir = freshRun();
  write(runDir, FILLED.replace('calc.runway.v1', 'calc.nope.v1'));
  const result = runGate(runDir, 'scenario');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /unknown formula_ref/);
});

test('a narrated output fails against the computed value', () => {
  const runDir = freshRun();
  write(runDir, FILLED.replace('| 1 | months |', '| 2 | months |'));
  const result = runGate(runDir, 'scenario');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /output 2 != computed 1/);
});

test('a non-numeric Basis input fails', () => {
  const runDir = freshRun();
  write(runDir, FILLED);
  const file = path.join(runDir, 'basis/basis.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  data.items[0].value = 'not a number';
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  const result = runGate(runDir, 'scenario');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /missing or non-numeric/);
});
