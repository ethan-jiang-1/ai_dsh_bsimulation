import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { webEgressDecision } from '../../packages/bizsim-pack/src/hitl/egress.mjs';
import { freshRun, writeBasis } from '../helpers/run.mjs';

test('a normal v2 run can use the web', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  assert.equal(webEgressDecision(runDir, 'web_fetch'), null);
  assert.equal(webEgressDecision(runDir, 'web_search'), null);
  assert.equal(webEgressDecision(runDir, 'read_file'), null);
});

test('a restricted source denies web tools', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  const file = path.join(runDir, 'basis/sources.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  data.sources.push({
    source_id: 'SRC-2',
    kind: 'local_file',
    locator: 'private/finance.xlsx',
    owner: 'lead',
    sha256: 'not_available',
    readiness: 'evidence_ready',
    sensitivity: 'restricted',
    note: 'internal only',
  });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  const decision = webEgressDecision(runDir, 'web_fetch');
  assert.equal(decision?.kind, 'deny');
  assert.match(decision.reason, /restricted/);
});

test('a v2 run with a missing ledger fails closed', () => {
  const runDir = freshRun({ type: 'quick_review' });
  fs.rmSync(path.join(runDir, 'basis/sources.json'));
  const decision = webEgressDecision(runDir, 'web_fetch');
  assert.equal(decision?.kind, 'deny');
  assert.match(decision.reason, /ledger is unreadable/);
});

test('a legacy run delegates to the old behavior', () => {
  const runDir = freshRun({ type: 'quick_review' });
  const file = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete state.run_schema_version;
  delete state.created_with;
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  assert.equal(webEgressDecision(runDir, 'web_fetch'), null);
});
