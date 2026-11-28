import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bsim, initViaCli, writeBasis, writeScenarios } from '../helpers/run.mjs';

test('bsim calc writes model outputs and never writes state', () => {
  const runDir = initViaCli('quick_review');
  writeBasis(runDir);
  writeScenarios(runDir);
  const before = fs.readFileSync(path.join(runDir, 'state.json'), 'utf8');
  const result = bsim(['calc', runDir]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /M1 calc\.runway\.v1 = 1 months/);
  const model = JSON.parse(fs.readFileSync(path.join(runDir, 'scenarios/model.json'), 'utf8'));
  assert.equal(model.derived[0].output, 1);
  assert.equal(model.derived[0].unit, 'months');
  assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), before);
});

test('bsim calc fails loudly on an unknown formula', () => {
  const runDir = initViaCli('quick_review');
  writeBasis(runDir);
  writeScenarios(runDir);
  const file = path.join(runDir, 'scenarios/model.json');
  const model = JSON.parse(fs.readFileSync(file, 'utf8'));
  model.derived[0].formula_ref = 'calc.nope.v1';
  fs.writeFileSync(file, `${JSON.stringify(model, null, 2)}\n`, 'utf8');
  const result = bsim(['calc', runDir]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /unknown formula_ref/);
});

test('bsim calc succeeds without rewriting when derived_not_applicable_reason is declared', () => {
  const runDir = initViaCli('quick_review');
  writeBasis(runDir);
  writeScenarios(runDir);
  const file = path.join(runDir, 'scenarios/model.json');
  const model = {
    schema_version: 1,
    drivers: [],
    scenarios: [],
    derived: [],
    derived_not_applicable_reason: 'CNY industrial equipment cashflow model has no matching closed-registry EUR SaaS formula',
  };
  fs.writeFileSync(file, `${JSON.stringify(model, null, 2)}\n`, 'utf8');
  const result = bsim(['calc', runDir]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /derived: not applicable/);
});
