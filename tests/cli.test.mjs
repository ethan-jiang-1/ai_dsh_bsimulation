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
  return execFileSync(process.execPath, [cli, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
}

test('bsim init/check/advance is a usable skeleton', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cli-'));
  const runDir = path.join(root, 'run');
  bsim(['init', runDir, '--bp', bp, '--type', 'stress_test']);
  assert.equal(readState(runDir).phase, 'intake');

  bsim(['check', runDir, '--gate', 'structure']);
  bsim(['advance', runDir, '--to', 'framed']);
  bsim(['advance', runDir, '--to', 'basis']);
  bsim(['advance', runDir, '--to', 'simulated']);
  assert.match(readState(runDir).basis_digest, /^[a-f0-9]{64}$/);
  bsim(['advance', runDir, '--to', 'reviewed']);
  assert.equal(readState(runDir).phase, 'reviewed');

  assert.throws(
    () => bsim(['advance', runDir, '--to', 'closed']),
    /gate final failed|Command failed/,
  );
  assert.equal(readState(runDir).phase, 'reviewed');
});


test('session link, feedback, trace, and trace gate are wired', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-trace-'));
  const runDir = path.join(root, 'run');
  bsim(['init', runDir, '--bp', bp, '--type', 'stress_test']);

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

  const home = path.join(root, 'home');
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
      bsim(['check', runDir, '--gate', 'trace'], { DSH_HOME: path.join(root, 'empty-home') });
      return null;
    } catch (error) {
      return error;
    }
  })();
  assert.ok(failed);
});


test('trace gate rejects a log without a completed assistant turn', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-trace-bad-'));
  const runDir = path.join(root, 'run');
  bsim(['init', runDir, '--bp', bp, '--type', 'quick_review']);
  bsim(['session', runDir, '--id', 'session-test-9999']);
  const home = path.join(root, 'home');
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
