import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { readState } from '../packages/bizsim-pack/src/lib/state.mjs';

const cli = path.resolve('packages/bizsim-pack/scripts/bsim/cli.mjs');
const bp = path.resolve('tests/fixtures/bp/sample.md');

function bsim(args) {
  return execFileSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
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
