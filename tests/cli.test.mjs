import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { readState } from '../packages/bizsim-pack/src/lib/state.mjs';

const cli = path.resolve('packages/bizsim-pack/scripts/bsim/cli.mjs');
const bp = path.resolve('tests/fixtures/bp/sample.md');

function bsim(args, env = {}) {
  return execFileSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function freshRun(type) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cli-'));
  const runDir = path.join(root, 'run');
  bsim(['init', runDir, '--bp', bp, '--type', type]);
  return runDir;
}

function advanceThrough(runDir, phases) {
  for (const phase of phases) bsim(['advance', runDir, '--to', phase]);
}

function writePanel(runDir) {
  fs.writeFileSync(path.join(runDir, 'panel/PANEL.md'), '# PANEL\n\nConsensus: conditional.\n', 'utf8');
  for (const lens of ['cfo', 'cmo', 'ops']) {
    fs.writeFileSync(
      path.join(runDir, `panel/verdicts/${lens}.json`),
      JSON.stringify({
        verdict: 'conditional',
        confidence: 0.6,
        top_strengths: [`${lens} strength`],
        top_risks: [`${lens} risk`],
        must_answer: [`${lens} question`],
        kill_criteria: [`${lens} kill`],
        basis_refs: ['B-001'],
      }),
      'utf8',
    );
  }
}

const FILLED_SCENARIOS = `# Scenarios

## Driver Tree

| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |
|---|---|---|---|---|---|---|
| D1 | D2 x 10 | B-001, B-002 | 100 | EUR | month 1-12 | none |

## Scenario Matrix

| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner |
|---|---|---|---|---|---|---|
| base | plan as written | D1 | 100 | none | cash < 0 | founder |
| upside | expansion | D1 | 120 | seats | 12 seats measured | founder |

## Notes
`;

function writeScenarios(runDir) {
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), FILLED_SCENARIOS, 'utf8');
}

function writePevA(runDir) {
  const lane = path.join(runDir, 'pev/a/iter-1');
  fs.mkdirSync(lane, { recursive: true });
  for (const name of ['PLAN', 'EXECUTE', 'DISPOSITION']) {
    fs.writeFileSync(path.join(lane, `${name}.md`), `# ${name}\n`, 'utf8');
  }
  fs.writeFileSync(path.join(lane, 'VALIDATE.md'), 'validation_verdict: pass\n', 'utf8');
}

test('bsim help lists every command', () => {
  const help = bsim(['--help']);
  for (const name of ['init', 'status', 'check', 'advance', 'decide', 'session', 'feedback', 'trace', 'publish']) {
    assert.match(help, new RegExp(`bsim ${name} `));
  }
});

test('bsim init/check/advance is a usable skeleton for a quick review', () => {
  const runDir = freshRun('quick_review');
  assert.equal(readState(runDir).phase, 'intake');

  bsim(['check', runDir, '--gate', 'structure']);
  writeScenarios(runDir);
  advanceThrough(runDir, ['framed', 'basis', 'simulated', 'reviewed']);
  assert.match(readState(runDir).basis_digest, /^[a-f0-9]{64}$/);
  assert.equal(readState(runDir).phase, 'reviewed');

  assert.throws(
    () => bsim(['advance', runDir, '--to', 'closed']),
    /final|Command failed/,
  );
  assert.equal(readState(runDir).phase, 'reviewed');
});

test('stress_test cannot reach reviewed without panel and PEV-A', () => {
  const runDir = freshRun('stress_test');
  advanceThrough(runDir, ['framed', 'basis', 'simulated']);
  writeScenarios(runDir);

  let error = null;
  try {
    bsim(['advance', runDir, '--to', 'reviewed']);
  } catch (caught) {
    error = caught;
  }
  assert.ok(error, 'advance to reviewed must fail without panel/PEV');
  const text = `${error?.stderr ?? ''}${error?.message ?? ''}`;
  assert.match(text, /panel/);
  assert.match(text, /pev/);
  assert.equal(readState(runDir).phase, 'simulated');

  writePanel(runDir);
  writePevA(runDir);
  bsim(['advance', runDir, '--to', 'reviewed']);
  assert.equal(readState(runDir).phase, 'reviewed');

  fs.writeFileSync(path.join(runDir, 'pev/a/iter-1/VALIDATE.md'), 'validation_verdict: fail\n', 'utf8');
  let closeError = null;
  try {
    bsim(['advance', runDir, '--to', 'closed']);
  } catch (caught) {
    closeError = caught;
  }
  assert.ok(closeError, 'close must re-check a regressed PEV-A');
  assert.match(`${closeError?.stderr ?? ''}${closeError?.message ?? ''}`, /pev/);
  assert.equal(readState(runDir).phase, 'reviewed');
});

test('decide records who supplied the decision', () => {
  const runDir = freshRun('quick_review');
  const file = path.join(runDir, 'decisions/DECISIONS.md');

  bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']);
  assert.match(fs.readFileSync(file, 'utf8'), /\| operator \| confirmed \|/);

  const before = fs.readFileSync(file, 'utf8');
  assert.throws(
    () => bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'robot']),
    /owner|Command failed/,
  );
  assert.equal(fs.readFileSync(file, 'utf8'), before);

  bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm']);
  assert.match(fs.readFileSync(file, 'utf8'), /\| user \| confirmed \|/);
});

test('session link, feedback, trace, and trace gate are wired', () => {
  const runDir = freshRun('quick_review');

  bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidate', 'C1']);
  assert.equal(readState(runDir).active_candidate, 'C1');
  bsim(['session', runDir, '--id', 'session-test-1234']);
  assert.equal(JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')).session_id, 'session-test-1234');

  bsim(['feedback', runDir, '--text', 'The churn assumption needs a source.', '--source', 'human', '--disposition', 'deferred']);
  const feedback = fs.readFileSync(path.join(runDir, 'human/FEEDBACK.md'), 'utf8');
  assert.match(feedback, /churn assumption/);
  assert.match(feedback, /session-test-1234/);

  const trace = bsim(['trace', runDir]);
  assert.match(trace, /# TRACE/);
  assert.match(trace, /session-test-1234/);
  assert.match(trace, /churn assumption/);

  const home = path.join(path.dirname(runDir), 'home');
  const sessionDir = path.join(home, 'sessions', '--test-group--', 'session-test-1234');
  fs.mkdirSync(sessionDir, { recursive: true });
  const events = [
    { type: 'session', id: 'session-test-1234', agentPreset: 'lead' },
    { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: '你是 BizSim 的推演主编（Lead）。' }] } } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'spawn_teammate' }] } } },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'OK' }] } } },
    { type: 'turn/end' },
  ];
  fs.writeFileSync(path.join(sessionDir, 'session.v4.jsonl'), `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
  const checked = bsim(['check', runDir, '--gate', 'trace'], { DSH_HOME: home });
  assert.match(checked, /PASS trace/);

  const failed = (() => {
    try {
      bsim(['check', runDir, '--gate', 'trace'], { DSH_HOME: path.join(path.dirname(runDir), 'empty-home') });
      return null;
    } catch (error) {
      return error;
    }
  })();
  assert.ok(failed);
});

test('trace gate rejects a log without a completed assistant turn', () => {
  const runDir = freshRun('quick_review');
  bsim(['session', runDir, '--id', 'session-test-9999']);
  const home = path.join(path.dirname(runDir), 'home');
  const sessionDir = path.join(home, 'sessions', '--test-group--', 'session-test-9999');
  fs.mkdirSync(sessionDir, { recursive: true });
  const events = [
    { type: 'session', id: 'session-test-9999', agentPreset: 'lead' },
    { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: '你是 BizSim 的推演主编（Lead）。' }] } } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'spawn_teammate' }] } } },
  ];
  fs.writeFileSync(path.join(sessionDir, 'session.v4.jsonl'), `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
  assert.throws(
    () => bsim(['check', runDir, '--gate', 'trace'], { DSH_HOME: home }),
    /gate|Command failed/,
  );
});
