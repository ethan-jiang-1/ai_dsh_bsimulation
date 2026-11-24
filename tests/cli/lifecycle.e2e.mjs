import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readState } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { advanceViaCli, bsim, initViaCli, writeCandidate, writeFinal, writePanel, writePevLane, BP } from '../helpers/run.mjs';
import { confirmFrame } from '../helpers/run.mjs';
import { readQuestion, readQuestionSafe } from '../../packages/bizsim-pack/src/lib/navigation.mjs';

function initRun(type) {
  return initViaCli(type, { seed: true });
}

function advance(runDir, phases) {
  return advanceViaCli(runDir, phases);
}

test('a compliant quick_review reaches closed', () => {
  const runDir = initRun('quick_review');
  advance(runDir, ['framed', 'basis', 'simulated', 'reviewed']);

  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator']).status, 0);
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0);
  writeFinal(runDir);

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

  writeCandidate(runDir, 'C1');
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidate', 'C1']).status, 0);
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
  const parent = path.dirname(runDir);
  const workspace = path.basename(parent) === 'runs' ? path.dirname(parent) : parent;
  const events = [
    { type: 'session', id: 'session-e2e-0001', agentPreset: 'lead', cwd: workspace },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: '你是 BizSim 的推演主编（Lead）。' }] } } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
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
  assert.equal(readState(noPresent).status, 'closed_unpublished');
});

test('re-advancing a published run keeps accepted_working_view', () => {
  const runDir = closedRun();
  const home = sessionHome(runDir);
  assert.equal(bsim(['session', runDir, '--id', 'session-e2e-0001'], { DSH_HOME: home }).status, 0);
  const published = bsim(['publish', runDir], { DSH_HOME: home });
  assert.equal(published.status, 0, published.stderr);
  const stateFile = path.join(runDir, 'state.json');
  const checkLog = path.join(runDir, 'logs/checks.md');
  const state = fs.readFileSync(stateFile, 'utf8');
  const checks = fs.readFileSync(checkLog, 'utf8');

  const again = bsim(['advance', runDir, '--to', 'closed']);
  assert.equal(again.status, 2);
  assert.match(again.stderr, /accepted_working_view|published/);
  assert.equal(readState(runDir).status, 'accepted_working_view');
  assert.equal(fs.readFileSync(stateFile, 'utf8'), state, 're-advancing rewrote the published state');
  assert.equal(fs.readFileSync(checkLog, 'utf8'), checks, 're-advancing appended a check row');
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

test('bsim init rejects a question that would change RUN.md structure and leaves no case directory', () => {
  for (const question of ['```', 'a <!-- b', '| a | b |']) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-question-'));
    const workspace = path.join(root, 'project');
    fs.mkdirSync(workspace, { recursive: true });
    const init = bsim(['init', '--workspace', workspace, '--slug', 'run', '--bp', BP, '--type', 'quick_review', '--question', question]);
    assert.notEqual(init.status, 0, `${question} must be refused`);
    assert.match(init.stderr, /question/i, `${question} is named`);
    const runs = path.join(workspace, 'runs');
    const entries = fs.existsSync(runs) ? fs.readdirSync(runs) : [];
    assert.deepEqual(entries.filter((name) => name.startsWith('case-')), [], `${question} leaves no case directory`);
  }

  // A question with a pipe that is not a table row, and a marker inside inline
  // code, stay literal text and remain readable after H0.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-question-'));
  const workspace = path.join(root, 'project');
  fs.mkdirSync(workspace, { recursive: true });
  const question = 'Is a price war winnable?';
  const init = bsim(['init', '--workspace', workspace, '--slug', 'run', '--bp', BP, '--type', 'quick_review', '--question', question]);
  assert.equal(init.status, 0, init.stderr);
  const runDir = path.join(workspace, 'runs', 'case-run');
  assert.equal(readQuestionSafe(runDir), '(H0 pending)');
  confirmFrame(runDir);
  assert.equal(readQuestion(runDir), question);
});

test('a structural single-line question is refused or read back verbatim after H0 confirm', () => {
  for (const question of ['# Heading', '<!-- hidden -->', '    indented code']) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-q276-'));
    const workspace = path.join(root, 'project');
    fs.mkdirSync(workspace, { recursive: true });
    const init = bsim(['init', '--workspace', workspace, '--slug', 'run', '--bp', BP, '--type', 'quick_review', '--question', question]);
    assert.notEqual(init.status, 0, `${question} must be refused at init`);
    {
      const runs = path.join(workspace, 'runs');
      const entries = fs.existsSync(runs) ? fs.readdirSync(runs) : [];
      assert.deepEqual(entries.filter((name) => name.startsWith('case-')), [], `${question} leaves no case`);
      continue;
    }
    // Accepted means it must survive H0 verbatim.
    const runDir = path.join(workspace, 'runs', 'case-run');
    confirmFrame(runDir);
    assert.equal(readQuestion(runDir), question, `${question} reads back verbatim`);
  }
});
