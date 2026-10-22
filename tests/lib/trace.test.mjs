import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGate } from '../../packages/bizsim-pack/src/lib/check.mjs';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';
import { attachSession } from '../../packages/bizsim-pack/src/lib/trace.mjs';
import { BP } from '../helpers/paths.mjs';

const bp = BP;

function withHome(home, fn) {
  const previous = process.env.DSH_HOME;
  if (home === undefined) delete process.env.DSH_HOME;
  else process.env.DSH_HOME = home;
  try {
    return fn();
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
  }
}

function freshRun() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-trace-'));
  const runDir = path.join(root, 'run');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  attachSession(runDir, 'session-missing-0001');
  return runDir;
}

test('trace gate names the sessions root it searched', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, false);
  const text = result.errors.join('; ');
  assert.match(text, /session-missing-0001/);
  assert.ok(text.includes(path.join(home, 'sessions')), text);
  assert.match(text, /set DSH_HOME/);
});

test('trace gate reports an unset DSH_HOME instead of throwing', () => {
  const runDir = freshRun();
  const result = withHome(undefined, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /DSH_HOME is unset/);
});

test('trace gate reports a session directory without a log', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  const dir = path.join(home, 'sessions', '--group--', 'session-missing-0001');
  fs.mkdirSync(dir, { recursive: true });
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, false);
  const text = result.errors.join('; ');
  assert.ok(text.includes(dir), text);
  assert.match(text, /no session\.v4\.jsonl/);
});

function writeSessionLog(home, sessionId, cwd) {
  const dir = path.join(home, 'sessions', '--group--', sessionId);
  fs.mkdirSync(dir, { recursive: true });
  const events = [
    { type: 'session', id: sessionId, agentPreset: 'lead', cwd },
    { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: '你是 BizSim 的推演主编（Lead）。' }] } } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'spawn_teammate' }] } } },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'OK' }] } } },
    { type: 'turn/end' },
  ];
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
}

test('trace gate rejects a session bound to another run directory', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.join(path.dirname(runDir), 'other-run'));
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, false);
  const text = result.errors.join('; ');
  assert.match(text, /belongs to .*other-run/);
  assert.ok(text.includes(path.resolve(runDir)), text);
});

test('attachSession refuses a session owned by another workspace', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-other-0002', path.join(path.dirname(runDir), 'other-run'));
  withHome(home, () => {
    assert.throws(() => attachSession(runDir, 'session-other-0002'), /belongs to .*other-run/);
  });
});

test('trace gate accepts a session bound to this run directory', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', runDir);
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, true, result.errors.join('; '));
});
