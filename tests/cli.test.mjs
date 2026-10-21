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
  fs.writeFileSync(path.join(sessionDir, 'session.v4.jsonl'), '', 'utf8');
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
