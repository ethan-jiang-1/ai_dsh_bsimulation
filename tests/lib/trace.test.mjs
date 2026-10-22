import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGate } from '../../packages/bizsim-pack/src/lib/check.mjs';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';
import { attachSession } from '../../packages/bizsim-pack/src/lib/trace.mjs';

const bp = path.resolve('tests/fixtures/bp/sample.md');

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
