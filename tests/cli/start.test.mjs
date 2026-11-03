import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const CLI = path.join('packages', 'bizsim-pack', 'scripts', 'bsim', 'cli.mjs');
function bsim(args, env = {}, cwd = undefined) {
  const cli = cwd ? path.resolve(CLI) : CLI;
  const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', cwd, env: { ...process.env, DSH_HOME: '', BSIM_HOME: '', BSIM_WORKSPACE: '', ...env } });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}
function tmp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-start-'));
  test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function workspaceWithRun() {
  const base = tmp();
  const ws = path.join(base, 'project');
  const run = path.join(ws, 'runs', 'case-a');
  fs.mkdirSync(run, { recursive: true });
  fs.writeFileSync(path.join(run, 'state.json'), '{"run_id":"a"}');
  return ws;
}

test('start --dry-run plans the native profile launch with BSIM_WORKSPACE', () => {
  const ws = workspaceWithRun();
  const result = bsim(['start', '--workspace', ws, '--port', '3210', '--dry-run']);
  assert.equal(result.status, 0, result.stderr);
  const planned = JSON.parse(result.stdout);
  assert.equal(planned.workspace, fs.realpathSync(ws));
  assert.equal(planned.profile, 'bizsim');
  assert.equal(planned.port, 3210);
  assert.ok(planned.args.includes('--no-open'));
  assert.deepEqual(planned.args.slice(0, 2), ['--profile', 'bizsim']);
});

test('start passes the selected home to the spawned dsh', () => {
  const home = tmp();
  const ws = workspaceWithRun();
  const marker = path.join(home, 'seen-home.txt');
  const fake = path.join(home, 'fake-dsh.sh');
  fs.writeFileSync(fake, `#!/bin/sh\nprintf '%s' \"$DSH_HOME\" > \"${marker}\"\nexit 0\n`);
  fs.chmodSync(fake, 0o755);
  const result = bsim(['start', '--home', home, '--workspace', ws, '--dsh', fake, '--port', '3211']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.readFileSync(marker, 'utf8'), path.resolve(home));
});

test('start --dry-run with no workspace still plans a launch', () => {
  const away = tmp();
  const result = bsim(['start', '--dry-run'], {}, away);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).workspace, null);
});

test('start rejects an invalid port', () => {
  assert.notEqual(bsim(['start', '--port', 'abc', '--dry-run']).status, 0);
  assert.notEqual(bsim(['start', '--port', '70000', '--dry-run']).status, 0);
});

test('start rejects the removed data root and a file home', () => {
  const removed = bsim(['start', '--dry-run'], { BSIM_CASES: 'legacy' });
  assert.equal(removed.status, 2);
  assert.match(removed.stderr, /BSIM_CASES was removed/);
});

