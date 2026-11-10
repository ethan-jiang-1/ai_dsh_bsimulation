import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';
import { validateState } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { describeSessionLookup, findSessionDir } from '../../packages/bizsim-pack/src/lib/session-log.mjs';
import { bsim, BP, ROOT } from '../helpers/run.mjs';

const PACK = path.join(ROOT, 'packages/bizsim-pack');

function caseDir(root, name) {
  const dir = path.join(root, name);
  initRun({ runDir: dir, bpPath: BP, runType: 'quick_review' });
  return dir;
}

test('init and index refuse to write inside the pack', () => {
  const init = bsim(['init', '--workspace', path.join(PACK, 'src'), '--slug', 'test-case', '--bp', BP, '--type', 'quick_review']);
  assert.equal(init.status, 2);
  assert.match(init.stderr, /inside the pack/);
  assert.equal(fs.existsSync(path.join(PACK, 'src', 'runs')), false);

  const index = bsim(['index', '--workspace', PACK], { BSIM_WORKSPACE: '' });
  assert.equal(index.status, 2);
  assert.match(index.stderr, /inside the pack/);
  assert.equal(fs.existsSync(path.join(PACK, 'runs', 'INDEX.md')), false);
});

test('two case bins on PATH resolve an external bsim instead of cycling', { skip: process.platform === 'win32' }, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cross-case-'));
  const a = caseDir(root, 'case-a');
  const b = caseDir(root, 'case-b');
  const ext = path.join(root, 'external');
  fs.mkdirSync(ext, { recursive: true });
  fs.writeFileSync(path.join(ext, 'bsim'), '#!/bin/sh\nprintf "external-bsim\\n"\n', { mode: 0o755 });
  const env = {
    ...process.env,
    BSIM_PACK: '',
    DSH_HOME: '',
    PATH: `${path.join(a, 'bin')}:${path.join(b, 'bin')}:${ext}:${path.dirname(process.execPath)}:/usr/bin:/bin`,
  };
  const shell = spawnSync('sh', [path.join(b, 'bin/bsim'), 'status', b], { encoding: 'utf8', env, timeout: 15000 });
  assert.equal(shell.status, 0, shell.stderr);
  assert.match(shell.stdout, /external-bsim/);
  const node = spawnSync(process.execPath, [path.join(b, 'bin/bsim.mjs'), 'status', b], { encoding: 'utf8', env, timeout: 15000 });
  assert.equal(node.status, 0, node.stderr);
  assert.match(node.stdout, /external-bsim/);
});

test('a session id cannot escape the sessions root', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-'));
  const home = path.join(root, 'home');
  fs.mkdirSync(path.join(home, 'sessions/group'), { recursive: true });
  fs.mkdirSync(path.join(root, 'outside'), { recursive: true });
  fs.writeFileSync(path.join(root, 'outside/session.v4.jsonl'), '{}\n');
  const previous = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  try {
    assert.equal(findSessionDir('../../../outside'), null);
    assert.equal(describeSessionLookup('../../../outside').dir, null);
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
  }

  const state = {
    run_id: 'case', run_type: 'quick_review', phase: 'intake', status: 'draft_by_agent',
    iteration: 0, bp_sha256: 'a'.repeat(64), basis_digest: null, active_decision: null,
    active_candidate: null, session_id: '../../../outside',
    created_at: new Date().toISOString(), updated_at: new Date().toISOString(), revision: 0,
    run_schema_version: 10, created_with: 'dsh-bizsim-pack@0.1.5',
    agent_pack: { name: 'dsh-bizsim-pack', version: '0.1.5', digest: 'b'.repeat(64) },
  };
  assert.throws(() => validateState(state), /session_id must be a session-/);
});
