import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildProjection, pendingHitl } from '../../../packages/bizsim-pack/src/cockpit/projection.mjs';
import { appendDecision, appendFeedback, decisionRejection, pendingBlockRequest } from '../../../packages/bizsim-pack/src/lib/ledger.mjs';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { BP } from '../../helpers/paths.mjs';

function makeRun(name, runType = 'quick_review') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-blocked-'));
  const runDir = path.join(root, 'runs', name);
  initRun({ runDir, bpPath: BP, runType });
  return runDir;
}

function setState(runDir, patch) {
  const file = path.join(runDir, 'state.json');
  const state = { ...JSON.parse(fs.readFileSync(file, 'utf8')), ...patch };
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  return state;
}

function writeDecisions(runDir, rows) {
  fs.mkdirSync(path.join(runDir, 'decisions'), { recursive: true });
  fs.writeFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    ['| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|', ...rows, ''].join('\n'),
    'utf8',
  );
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


test('a blocked run whose candidate route is exhausted names the retry cap, not resume', () => {
  const runDir = makeRun('case-blocked-exhausted');
  const state = blockRun(runDir);
  // Both terminal reasons at once: the human recorded block, and the candidate lane
  // already failed three times. "Record resume" would send the reader down a route
  // that cannot continue, so the cap is the reason to report.
  fs.writeFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    [
      '| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|',
      '| DEC-001 | candidate_selection | reviewed | select | C1 | user | confirmed | |',
      '| DEC-003 | block_disposition | validated | block | none | user | confirmed | human chose block |',
      '',
    ].join('\n'),
    'utf8',
  );
  const laneDir = path.join(runDir, 'candidates', 'C1', 'pev', 'c');
  fs.mkdirSync(path.join(runDir, 'candidates', 'C1'), { recursive: true });
  fs.writeFileSync(path.join(runDir, 'candidates', 'C1', 'PLAN.md'), '# PLAN\n', 'utf8');
  for (const iteration of [1, 2, 3]) {
    const lane = path.join(laneDir, `iter-${iteration}`);
    fs.mkdirSync(lane, { recursive: true });
    fs.writeFileSync(path.join(lane, 'VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: fail\n', 'utf8');
  }
  const hitl = pendingHitl(runDir, state);
  assert.equal(hitl.type, 'blocked');
  assert.match(hitl.reason, /retry cap exhausted/, `both-reason run reported: ${hitl.reason}`);
});


test('a candidates-route H2 is not offered at reviewed, where the writer refuses it', () => {
  const runDir = makeRun('case-candidates-h2', 'decision_review');
  const state = setState(runDir, { phase: 'reviewed', status: 'human_review_needed' });
  writeDecisions(runDir, [
    '| DEC-003 | review_route | reviewed | candidates | none | user | confirmed | |',
    '| DEC-004 | candidate_selection | reviewed | select | A1,B1,C1 | user | confirmed | |',
  ]);

  // The writer refuses H2 at this phase; the projection must offer nothing.
  assert.match(decisionRejection(runDir, state, 'candidate_disposition', 'adopt'), /recorded at validated/);
  assert.equal(pendingHitl(runDir, state), null, 'the projection must not offer a decision the writer refuses');
});

test('a superseded run projects no answerable hitl and no block request', () => {
  const runDir = makeRun('case-superseded', 'quick_review');
  const state = setState(runDir, { phase: 'intake', status: 'superseded' });
  writeDecisions(runDir, ['| DEC-001 | block_disposition | intake | supersede | none | user | confirmed | |']);

  assert.equal(pendingHitl(runDir, state), null);

  const projection = buildProjection(runDir);
  assert.equal(projection.ask?.hitl, null, 'a superseded run must not offer an answer');
  const refusals = projection.process?.refusals ?? [];
  assert.equal(
    refusals.some((refusal) => /block requested/.test(refusal)),
    false,
    `a recorded disposition must not be requested again: ${refusals.join(' | ')}`,
  );
});

test('a recorded block_disposition clears the pending block request', () => {
  const runDir = makeRun('case-block-request', 'quick_review');
  // What `bsim block` records: one pending human_decision request.
  fs.mkdirSync(path.join(runDir, 'human'), { recursive: true });
  fs.writeFileSync(
    path.join(runDir, 'human/FEEDBACK.md'),
    [
      '# Feedback (append-only)',
      '',
      '| timestamp | phase | source | session_id | feedback | disposition | route | evidence |',
      '|---|---|---|---|---|---|---|---|',
      '| 2026-12-02T00:00:00Z | intake | human | none | blocked: demo | pending | human_decision | |',
      '',
    ].join('\n'),
    'utf8',
  );
  assert.equal(pendingBlockRequest(runDir), 'blocked: demo');

  // A free-form row on the same route is not a block_disposition and must not clear it.
  appendFeedback(runDir, { text: 'unrelated note', disposition: 'deferred', route: 'human_decision' });
  assert.equal(pendingBlockRequest(runDir), 'blocked: demo', 'an unrelated human_decision row resolved the request');

  appendDecision(runDir, { type: 'block_disposition', option: 'block' });
  appendDecision(runDir, { type: 'block_disposition', option: 'resume' });
  assert.equal(pendingBlockRequest(runDir), null, 'the recorded disposition must answer its own request');
});
