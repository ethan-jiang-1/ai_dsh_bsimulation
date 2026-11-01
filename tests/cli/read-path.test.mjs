import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveWorkspace } from '../../packages/bizsim-pack/scripts/bsim/commands/runs.mjs';
import { bsim } from '../helpers/run.mjs';

function tmp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-read-'));
  test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function withEnv(vars, fn) {
  const saved = {};
  for (const key of Object.keys(vars)) {
    saved[key] = process.env[key];
    if (vars[key] === null) delete process.env[key];
    else process.env[key] = vars[key];
  }
  try {
    return fn();
  } finally {
    for (const key of Object.keys(saved)) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
}

/** A real project workspace: `<dir>/runs/case-a/state.json`. */
function workspace(dir) {
  fs.mkdirSync(path.join(dir, 'runs', 'case-a'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'runs', 'case-a', 'state.json'), '{"run_id":"case-a"}');
}

function writeSetupRecord(home, record) {
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true });
  const base = {
    home,
    profile: 'bizsim',
    workspaceDocuments: path.join(home, 'workspace-documents'),
    binDir: path.join(home, 'bin'),
    installSpec: 'file:x',
    port: 3132,
    pack: { name: 'dsh-bizsim-pack', version: '0.0.0', digest: 'a'.repeat(64) },
  };
  fs.writeFileSync(path.join(home, 'bizsim', 'setup.json'), JSON.stringify({
    schema: 2,
    profiles: { bizsim: { ...base, ...record } },
  }));
}

test('an explicit workspace resolves to its runs container', () => {
  const ws = tmp();
  workspace(ws);
  const resolved = resolveWorkspace({ explicit: ws });
  assert.equal(resolved.workspace, path.resolve(ws));
  assert.equal(resolved.root, path.join(ws, 'runs'));
  assert.equal(resolved.source, 'argument');
});

test('BSIM_WORKSPACE resolves when no --workspace is passed', () => {
  const ws = tmp();
  workspace(ws);
  withEnv({ BSIM_WORKSPACE: ws, BSIM_CASES: null, BSIM_HOME: null, DSH_HOME: null }, () => {
    const resolved = resolveWorkspace({});
    assert.equal(resolved.root, path.join(ws, 'runs'));
    assert.equal(resolved.source, 'env');
  });
});

test('the setup record resolves when the env is empty', () => {
  const home = tmp();
  const ws = tmp();
  workspace(ws);
  writeSetupRecord(home, { workspace: { path: ws } });
  withEnv({ BSIM_WORKSPACE: null, BSIM_CASES: null, BSIM_HOME: null, DSH_HOME: home }, () => {
    const resolved = resolveWorkspace({});
    assert.equal(resolved.root, path.join(ws, 'runs'));
    assert.equal(resolved.source, 'setup:bizsim');
  });
});

test('a legacy casesRoot record is refused with a migration message', () => {
  const home = tmp();
  writeSetupRecord(home, { casesRoot: tmp() });
  withEnv({ BSIM_WORKSPACE: null, BSIM_CASES: null, BSIM_HOME: null, DSH_HOME: home }, () => {
    assert.throws(() => resolveWorkspace({}), /legacy casesRoot.*bsim setup --workspace/);
  });
});

test('BSIM_CASES is refused with a removal message', () => {
  const legacy = tmp();
  withEnv({ BSIM_CASES: legacy, BSIM_WORKSPACE: null, BSIM_HOME: null, DSH_HOME: null }, () => {
    assert.throws(() => resolveWorkspace({}), /BSIM_CASES was removed in 0\.3\.0/);
  });
  const cli = bsim(['list'], { BSIM_CASES: legacy, BSIM_WORKSPACE: '' });
  assert.equal(cli.status, 2);
  assert.match(cli.stderr, /BSIM_CASES was removed in 0\.3\.0/);
});

test('an ancestor whose runs/ qualifies resolves from the cwd', () => {
  const ws = tmp();
  workspace(ws);
  const nested = path.join(ws, 'notes', 'deep');
  fs.mkdirSync(nested, { recursive: true });
  const previous = process.cwd();
  process.chdir(nested);
  try {
    withEnv({ BSIM_WORKSPACE: null, BSIM_CASES: null, BSIM_HOME: null, DSH_HOME: null }, () => {
      const resolved = resolveWorkspace({});
      assert.equal(resolved.workspace, fs.realpathSync.native(ws));
      assert.equal(resolved.root, path.join(fs.realpathSync.native(ws), 'runs'));
      assert.equal(resolved.source, 'ancestor');
    });
  } finally {
    process.chdir(previous);
  }
});

test('a missing workspace fails with actionable commands', () => {
  const ws = tmp();
  const missing = path.join(ws, 'nope');
  assert.throws(() => resolveWorkspace({ explicit: missing }), /does not exist/);
  const file = path.join(ws, 'file');
  fs.writeFileSync(file, 'x');
  assert.throws(() => resolveWorkspace({ explicit: file }), /is not a directory/);
});

test('list and index read only the named workspace', () => {
  const ws = tmp();
  workspace(ws);
  const listed = bsim(['list', '--workspace', ws], { BSIM_WORKSPACE: '', BSIM_CASES: '' });
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, /case-a/);
  const indexed = bsim(['index', '--workspace', ws], { BSIM_WORKSPACE: '', BSIM_CASES: '' });
  assert.equal(indexed.status, 0, indexed.stderr);
  assert.match(fs.readFileSync(path.join(ws, 'runs', 'INDEX.md'), 'utf8'), /case-a/);
});

test('list and index reject the removed --data flag', () => {
  const ws = tmp();
  workspace(ws);
  for (const command of ['list', 'index']) {
    const result = bsim([command, '--workspace', ws, '--data', ws]);
    assert.equal(result.status, 2, command);
    assert.match(result.stderr, /unknown flag/);
  }
});
