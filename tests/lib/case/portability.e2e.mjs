import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { bsim, freshRun, ROOT } from '../../helpers/run.mjs';

const PACK = path.join(ROOT, 'packages/bizsim-pack');

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file, out);
    else out.push(file);
  }
  return out;
}

test('bin/bsim is a resolver, not an absolute pointer', () => {
  const runDir = freshRun();
  const wrapper = fs.readFileSync(path.join(runDir, 'bin/bsim'), 'utf8');
  assert.match(wrapper, /BSIM_PACK/);
  assert.match(wrapper, /candidate_abs/);
  assert.doesNotMatch(wrapper, new RegExp(ROOT.replaceAll('/', '\\/')));
});

test('a moved case runs with BSIM_PACK and names a bad one', () => {
  const runDir = freshRun();
  const movedWorkspace = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-moved-')), 'project');
  const moved = path.join(movedWorkspace, 'runs', 'case-x');
  fs.mkdirSync(path.dirname(moved), { recursive: true });
  fs.cpSync(runDir, moved, { recursive: true });
  const ok = spawnSync('sh', [path.join(moved, 'bin/bsim'), 'status', moved], {
    encoding: 'utf8',
    env: { ...process.env, BSIM_PACK: PACK },
  });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /"run_id": "case-run"/);
  const check = bsim(['check', moved, '--gate', 'pack'], { BSIM_PACK: PACK });
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /PASS pack/);
  const list = bsim(['list', '--workspace', movedWorkspace], { BSIM_PACK: PACK, BSIM_WORKSPACE: '' });
  assert.equal(list.status, 0, list.stderr);
  assert.match(list.stdout, /case-x/);
  const bad = spawnSync('sh', [path.join(moved, 'bin/bsim'), 'status', moved], {
    encoding: 'utf8',
    env: { ...process.env, BSIM_PACK: '/no/such/pack' },
  });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /BSIM_PACK/);
});

test('a moved case contains no creating-machine path', () => {
  const runDir = freshRun();
  const moved = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-relative-')), 'case-x');
  fs.cpSync(runDir, moved, { recursive: true });
  for (const file of walk(moved)) {
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, new RegExp(ROOT.replaceAll('/', '\\/')), file);
    assert.doesNotMatch(text, /\/Users\//, file);
  }
});

test('a copied case with a non-ASCII path stays readable', () => {
  const runDir = freshRun();
  const movedWorkspace = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-unicode-')), 'project-客户');
  const moved = path.join(movedWorkspace, 'runs', 'case-客户 2026');
  fs.mkdirSync(path.dirname(moved), { recursive: true });
  fs.cpSync(runDir, moved, { recursive: true });
  const status = spawnSync('sh', [path.join(moved, 'bin/bsim'), 'status', moved], {
    encoding: 'utf8',
    env: { ...process.env, BSIM_PACK: PACK },
  });
  assert.equal(status.status, 0, status.stderr);
  assert.match(status.stdout, /"run_id": "case-run"/);
  assert.match(status.stderr, /renamed/);
  const list = bsim(['list', '--workspace', movedWorkspace], { BSIM_PACK: PACK, BSIM_WORKSPACE: '' });
  assert.equal(list.status, 0, list.stderr);
  assert.match(list.stdout, /case-客户 2026/);
});

test('BSIM_WORKSPACE resolves the list root and BSIM_CASES is rejected', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cases-'));
  const first = path.join(workspace, 'runs', 'case-a');
  const second = path.join(workspace, 'runs', 'case-b');
  const { initRun } = await import('../../../packages/bizsim-pack/src/lib/init.mjs');
  initRun({ runDir: first, bpPath: path.join(ROOT, 'tests/fixtures/bp/sample.md'), runType: 'quick_review' });
  initRun({ runDir: second, bpPath: path.join(ROOT, 'tests/fixtures/bp/sample.md'), runType: 'quick_review' });
  const listed = bsim(['list'], { BSIM_WORKSPACE: workspace, BSIM_CASES: '' });
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, /case-a/);
  assert.match(listed.stdout, /case-b/);
  const removed = bsim(['list'], { BSIM_CASES: workspace, BSIM_WORKSPACE: '' });
  assert.equal(removed.status, 2);
  assert.match(removed.stderr, /BSIM_CASES was removed in 0\.3\.0/);
});

test('a repository-shaped pack above the workspace is not a resolver branch', { skip: process.platform === 'win32' }, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-repo-fallback-'));
  const runDir = path.join(root, 'runs', 'case');
  fs.mkdirSync(path.join(root, 'packages'), { recursive: true });
  fs.symlinkSync(PACK, path.join(root, 'packages', 'bizsim-pack'), 'dir');
  const { initRun } = await import('../../../packages/bizsim-pack/src/lib/init.mjs');
  initRun({ runDir, bpPath: path.join(ROOT, 'tests/fixtures/bp/sample.md'), runType: 'quick_review' });
  const cleanPath = `${path.dirname(process.execPath)}:/usr/bin:/bin`;
  const env = { ...process.env, BSIM_PACK: '', DSH_HOME: '', PATH: cleanPath };
  for (const [label, command] of [
    ['shell', ['sh', [path.join(runDir, 'bin/bsim'), 'status', runDir]]],
    ['node', [process.execPath, [path.join(runDir, 'bin/bsim.mjs'), 'status', runDir]]],
  ]) {
    const result = spawnSync(command[0], command[1], { encoding: 'utf8', env });
    assert.notEqual(result.status, 0, `${label} must not resolve through the checkout`);
    const output = `${result.stdout}${result.stderr}`;
    assert.doesNotMatch(output, /packages\/bizsim-pack/, `${label} names the checkout layout`);
    assert.match(output, /BSIM_PACK|install the pack/i, `${label} does not name the install action`);
  }
});

test('a fresh case ships a Windows cmd shim and a Node resolver', () => {
  const runDir = freshRun();
  const cmd = fs.readFileSync(path.join(runDir, 'bin/bsim.cmd'), 'utf8');
  const node = fs.readFileSync(path.join(runDir, 'bin/bsim.mjs'), 'utf8');
  assert.match(cmd, /node "%~dp0bsim\.mjs" %\*/);
  assert.match(node, /BSIM_PACK/);
  assert.doesNotMatch(node, new RegExp(ROOT.replaceAll('/', '\\/')));
});

test('bin/bsim skips itself and finds the next bsim on PATH', () => {
  const runDir = freshRun();
  const fakeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-fake-path-'));
  const fake = path.join(fakeDir, 'bsim');
  fs.writeFileSync(fake, '#!/bin/sh\nprintf "external-bsim\\n"\n', { mode: 0o755 });
  fs.chmodSync(fake, 0o755);
  const env = {
    ...process.env,
    BSIM_PACK: '',
    DSH_HOME: '',
    PATH: `${path.join(runDir, 'bin')}:${fakeDir}:${path.dirname(process.execPath)}:/usr/bin:/bin`,
  };
  const result = spawnSync('sh', [path.join(runDir, 'bin/bsim'), 'status', runDir], {
    encoding: 'utf8',
    env,
    timeout: 5000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /external-bsim/);
});

test('describeManualDrift warning never leaks checkout-relative packages/bizsim-pack/scaffold path', () => {
  const runDir = freshRun();
  fs.writeFileSync(path.join(runDir, 'AGENTS.md'), '# STALE MANUAL\n', 'utf8');
  const status = bsim(['status', runDir]);
  assert.equal(status.status, 0, status.stderr);
  assert.match(status.stderr, /run manual does not match the pack/);
  assert.doesNotMatch(status.stderr, /packages\/bizsim-pack\/scaffold/, `manual drift warning leaked checkout path: ${status.stderr}`);
});
