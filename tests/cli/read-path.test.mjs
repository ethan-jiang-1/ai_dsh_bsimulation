import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveCasesRoot } from '../../packages/bizsim-pack/scripts/bsim/commands/runs.mjs';

function tmp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-read-'));
  test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function withEnv(vars, fn) {
  const saved = {};
  for (const key of Object.keys(vars)) { saved[key] = process.env[key]; if (vars[key] === null) delete process.env[key]; else process.env[key] = vars[key]; }
  try { return fn(); } finally {
    for (const key of Object.keys(saved)) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
  }
}
function runSet(dir) {
  fs.mkdirSync(path.join(dir, 'runs', 'case-a'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'runs', 'case-a', 'state.json'), '{"run_id":"a"}');
}

test('an explicit workspace resolves to its runs container', () => {
  const ws = tmp();
  runSet(ws);
  const resolved = resolveCasesRoot(['list', ws]);
  assert.equal(resolved.root, path.join(ws, 'runs'));
  assert.equal(resolved.source, 'argument');
});

test('a bare explicit directory keeps the legacy run-set meaning', () => {
  const dir = tmp();
  const resolved = resolveCasesRoot(['list', dir]);
  assert.equal(resolved.root, path.resolve(dir));
});

test('a positional path outranks BSIM_CASES', () => {
  const dir = tmp();
  const env = tmp();
  withEnv({ BSIM_CASES: env }, () => {
    const resolved = resolveCasesRoot(['list', dir]);
    assert.equal(resolved.source, 'argument');
    assert.equal(resolved.root, path.resolve(dir));
  });
});

test('BSIM_WORKSPACE outranks BSIM_CASES and expands to runs', () => {
  const ws = tmp();
  runSet(ws);
  const legacy = tmp();
  withEnv({ BSIM_WORKSPACE: ws, BSIM_CASES: legacy }, () => {
    const resolved = resolveCasesRoot(['list']);
    assert.equal(resolved.source, 'env');
    assert.equal(resolved.root, path.join(ws, 'runs'));
  });
});

test('a record without workspace keeps the legacy case-root path', () => {
  const home = tmp();
  const cases = tmp();
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true });
  fs.writeFileSync(path.join(home, 'bizsim', 'setup.json'), JSON.stringify({
    schema: 2,
    profiles: { bizsim: {
      home, profile: 'bizsim', workspaceDocuments: path.join(home, 'workspace-documents'),
      binDir: path.join(home, 'bin'), installSpec: 'file:x', port: 3132,
      pack: { name: 'dsh-bizsim-pack', version: '0.0.0', digest: 'a'.repeat(64) },
      casesRoot: cases,
    } },
  }));
  withEnv({ DSH_HOME: home, BSIM_CASES: null, BSIM_WORKSPACE: null }, () => {
    const resolved = resolveCasesRoot(['list']);
    assert.equal(resolved.root, path.resolve(cases));
    assert.match(resolved.source, /^setup:/);
  });
});
