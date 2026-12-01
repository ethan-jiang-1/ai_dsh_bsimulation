import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildProjection, pendingHitl } from '../../../packages/bizsim-pack/src/cockpit/projection.mjs';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { BP } from '../../helpers/paths.mjs';

function makeRun(name) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-blocked-'));
  const runDir = path.join(root, 'runs', name);
  initRun({ runDir, bpPath: BP, runType: 'quick_review' });
  return runDir;
}

function blockRun(runDir) {
  const file = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(file, 'utf8'));
  state.status = 'blocked';
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  fs.mkdirSync(path.join(runDir, 'decisions'), { recursive: true });
  fs.writeFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    [
      '| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|',
      '| DEC-003 | block_disposition | validated | block | none | user | confirmed | human chose block |',
      '',
    ].join('\n'),
    'utf8',
  );
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

test('a terminally blocked run projects a blocked hitl and refuses answer controls', () => {
  const runDir = makeRun('case-blocked');
  const state = blockRun(runDir);

  // The single writer recorded a terminal block; the projection must not offer the
  // human another decision. The CLI refuses that decision ("run is blocked; record
  // block_disposition resume first"), so a UI that invites it is lying.
  const hitl = pendingHitl(runDir, state);
  assert.ok(hitl, 'a blocked run must still report a human-visible state');
  assert.equal(hitl.type, 'blocked', `blocked run offered hitl.type=${hitl.type}`);

  const projection = buildProjection(runDir);
  assert.equal(projection.ask?.hitl?.type, 'blocked', 'the brief must not offer an answer for a blocked run');
  const refusals = projection.process?.refusals ?? [];
  assert.ok(
    Array.isArray(refusals) && refusals.length > 0,
    'a blocked run must carry a refusal naming why it cannot be answered',
  );
});

test('an unblocked run at the same phase still offers its normal decision', () => {
  const runDir = makeRun('case-live');
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  assert.notEqual(state.status, 'blocked');
  const hitl = pendingHitl(runDir, state);
  assert.ok(hitl, 'a live run must still report its pending decision');
  assert.notEqual(hitl.type, 'blocked', 'a live run must not be reported as blocked');
});
