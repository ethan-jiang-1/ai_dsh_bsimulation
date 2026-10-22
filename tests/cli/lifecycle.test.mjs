import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readState } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { BP, bsim, seedReviewed, writeFinal, writePanel, writePevLane } from '../helpers/run.mjs';

function initRun(type) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-lifecycle-'));
  const runDir = path.join(root, 'run');
  const init = bsim(['init', runDir, '--bp', BP, '--type', type]);
  assert.equal(init.status, 0, init.stderr);
  seedReviewed(runDir);
  return runDir;
}

function advance(runDir, phases) {
  for (const phase of phases) {
    const result = bsim(['advance', runDir, '--to', phase]);
    assert.equal(result.status, 0, `${phase}: ${result.stderr}`);
  }
}

test('a compliant quick_review reaches closed', () => {
  const runDir = initRun('quick_review');
  advance(runDir, ['framed', 'basis', 'simulated', 'reviewed']);

  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator']).status, 0);
  writeFinal(runDir);
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0);

  const closed = bsim(['advance', runDir, '--to', 'closed']);
  assert.equal(closed.status, 0, closed.stderr);
  assert.equal(readState(runDir).phase, 'closed');

  // `all` is the maximal audit: a quick_review has no panel and no linked
  // session, so its obligations are the two gates the closed phase assigns.
  for (const gate of ['structure', 'final']) {
    const checked = bsim(['check', runDir, '--gate', gate]);
    assert.equal(checked.status, 0, checked.stdout);
  }
});

test('a compliant decision_review completes candidates, validated, and closed', () => {
  const runDir = initRun('decision_review');
  advance(runDir, ['framed', 'basis', 'simulated']);

  writePanel(runDir);
  writePevLane(runDir, 'pev/a', 1, 'pass');
  advance(runDir, ['reviewed']);

  assert.equal(bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidate', 'C1']).status, 0);
  fs.mkdirSync(path.join(runDir, 'candidates/C1'), { recursive: true });
  fs.writeFileSync(path.join(runDir, 'candidates/C1/PLAN.md'), '# C1 plan\n\nBuilt on B-001.\n', 'utf8');
  writePevLane(runDir, 'candidates/C1/pev/c', 1, 'pass');
  advance(runDir, ['candidates', 'validated']);

  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0);
  writeFinal(runDir);
  advance(runDir, ['closed']);
  assert.equal(readState(runDir).phase, 'closed');
});

function closedRun() {
  const runDir = initRun('quick_review');
  advance(runDir, ['framed', 'basis', 'simulated', 'reviewed']);
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0);
  writeFinal(runDir);
  advance(runDir, ['closed']);
  return runDir;
}

function sessionHome(runDir, { presented = true } = {}) {
  const home = path.join(path.dirname(runDir), 'home');
  const dir = path.join(home, 'sessions', '--group--', 'session-e2e-0001');
  fs.mkdirSync(dir, { recursive: true });
  const events = [
    { type: 'session', id: 'session-e2e-0001', agentPreset: 'lead', cwd: runDir },
    { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: '你是 BizSim 的推演主编（Lead）。' }] } } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'spawn_teammate' }] } } },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'FINAL delivered.' }] } } },
    { type: 'turn/end' },
  ];
  if (presented) {
    events.push({ type: 'deliverables/presented', data: { files: [{ path: path.join(runDir, 'deliverables/FINAL.md') }] } });
  }
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
  return home;
}

test('a closed run publishes after present, and refuses without it', () => {
  const runDir = closedRun();
  const home = sessionHome(runDir);
  assert.equal(readState(runDir).phase, 'closed');

  const linked = bsim(['session', runDir, '--id', 'session-e2e-0001'], { DSH_HOME: home });
  assert.equal(linked.status, 0, linked.stderr);
  const published = bsim(['publish', runDir], { DSH_HOME: home });
  assert.equal(published.status, 0, published.stderr);
  assert.equal(readState(runDir).status, 'accepted_working_view');

  const noPresent = closedRun();
  const plainHome = sessionHome(noPresent, { presented: false });
  assert.equal(bsim(['session', noPresent, '--id', 'session-e2e-0001'], { DSH_HOME: plainHome }).status, 0);
  const refused = bsim(['publish', noPresent], { DSH_HOME: plainHome });
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /present/);
  assert.equal(readState(noPresent).status, 'draft_by_agent');
});

test('reviewed without FINAL stays reviewed, and the failure names the gate', () => {
  const runDir = initRun('quick_review');
  advance(runDir, ['framed', 'basis', 'simulated', 'reviewed']);
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0);

  const blocked = bsim(['advance', runDir, '--to', 'closed']);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /final/);
  assert.equal(readState(runDir).phase, 'reviewed');
});
