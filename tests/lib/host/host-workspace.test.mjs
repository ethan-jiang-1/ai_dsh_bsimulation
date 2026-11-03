import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isRunDir, runsIn, resolveRunForSession, runInsideWorkspace } from '../../../packages/bizsim-pack/src/host/workspace.mjs';

function tmp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-hostws-'));
  test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function run(ws, name) {
  const dir = path.join(ws, 'runs', name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'state.json'), '{"run_id":"x"}');
  return dir;
}
const sessionOn = (cwd) => ({ header: { cwd } });

test('a run is a directory with state.json; runsIn skips dot and underscore', () => {
  const ws = tmp();
  const a = run(ws, 'case-a');
  fs.mkdirSync(path.join(ws, 'runs', '.archive'), { recursive: true });
  fs.mkdirSync(path.join(ws, 'runs', '_staging', 'x'), { recursive: true });
  assert.equal(isRunDir(a), true);
  assert.equal(isRunDir(path.join(ws, 'runs', '.archive')), false);
  assert.deepEqual(runsIn(ws), [a]);
});

test('a legacy session whose cwd is the run is rejected with a migration message', () => {
  const ws = tmp();
  const a = run(ws, 'case-a');
  const resolved = resolveRunForSession(sessionOn(a), { workingDirectory: { get: () => a } });
  assert.match(resolved.error, /legacy-cwd-is-run/);
  assert.equal(resolved.run, undefined);
});

test('a session on the workspace resolves the single run', () => {
  const ws = tmp();
  const a = run(ws, 'case-a');
  assert.equal(resolveRunForSession(sessionOn(ws), {}).run, a);
});

test('two runs without a binding is an error, never a guess', () => {
  const ws = tmp();
  run(ws, 'case-a');
  run(ws, 'case-b');
  const resolved = resolveRunForSession(sessionOn(ws), {});
  assert.match(resolved.error, /multiple runs/);
  assert.equal(resolved.run, undefined);
});

test('an explicit binding wins and a missing binding directory is reported', () => {
  const ws = tmp();
  const a = run(ws, 'case-a');
  run(ws, 'case-b');
  assert.equal(resolveRunForSession(sessionOn(ws), { bound: a }).run, a);
  assert.match(resolveRunForSession(sessionOn(ws), { bound: path.join(ws, 'runs', 'gone') }).error, /is gone/);
});

test('containment accepts a run under runs/ and rejects anything else', () => {
  const ws = tmp();
  const a = run(ws, 'case-a');
  assert.equal(runInsideWorkspace(a, ws), true);
  assert.equal(runInsideWorkspace(ws, ws), false);
  assert.equal(runInsideWorkspace(path.join(ws, 'runs', '..', 'x'), ws), false);
});

test('containment resolves symlinks instead of trusting the written path', () => {
  // The host predicate used to compare `path.resolve` results, so a symlinked run
  // that actually lived outside the workspace passed, and a workspace reached
  // through a symlink failed. It now shares `lib/paths.mjs:insidePath`.
  const ws = tmp();
  const a = run(ws, 'case-a');
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-outside-'));
  fs.mkdirSync(path.join(outside, 'state.json'), { recursive: true });

  const escape = path.join(ws, 'runs', 'case-escape');
  fs.symlinkSync(outside, escape, 'dir');
  assert.equal(runInsideWorkspace(escape, ws), false, 'a symlinked run that lives outside the workspace must be refused');

  const linkWorkspace = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-link-')), 'project');
  fs.symlinkSync(ws, linkWorkspace, 'dir');
  assert.equal(runInsideWorkspace(a, linkWorkspace), true, 'a workspace reached through a symlink must still contain its runs');
});

test('enterSession binds a contained run and reports every refusal', async () => {
  const { enterSession } = await import('../../../packages/bizsim-pack/src/host/workspace.mjs');
  const ws = tmp();
  const a = run(ws, 'case-a');
  const outside = tmp();
  const stranger = path.join(outside, 'runs', 'case-z');
  fs.mkdirSync(stranger, { recursive: true });
  fs.writeFileSync(path.join(stranger, 'state.json'), '{}');
  const agent = { session: { header: { cwd: ws } } };
  const ctxWith = (set) => ({
    get: (name) => (name === 'agents' ? { get: () => agent } : name === 'workingDirectory' ? { set } : null),
  });
  const ok = await enterSession(ctxWith(async () => a), { sessionId: 's1', run: a });
  assert.equal(ok.run, a);
  const notRun = await enterSession(ctxWith(async () => a), { sessionId: 's1', run: path.join(ws, 'runs') });
  assert.match(notRun.error, /not a run bundle/);
  const outsideErr = await enterSession(ctxWith(async () => a), { sessionId: 's1', run: stranger });
  assert.match(outsideErr.error, /outside/);
  const noAgent = await enterSession({ get: () => ({ get: () => undefined }) }, { sessionId: 's2', run: a });
  assert.match(noAgent.error, /no live agent/);
  const noService = await enterSession({ get: (n) => (n === 'agents' ? { get: () => agent } : null) }, { sessionId: 's1', run: a });
  assert.match(noService.error, /unavailable/);
  const throws = await enterSession(ctxWith(async () => { throw new Error('boom'); }), { sessionId: 's1', run: a });
  assert.match(throws.error, /could not bind/);
});

test('boundRunForUrl resolves ?session= and ignores ?run=', async () => {
  const { boundRunForUrl } = await import('../../../packages/bizsim-pack/src/cockpit/routes.mjs');
  const ws = tmp();
  const a = run(ws, 'case-a');
  const ctx = {
    get: (name) => (name === 'agents'
      ? { get: (id) => (id === 's1' ? { session: { header: { cwd: ws } } } : undefined) }
      : name === 'workingDirectory' ? { get: () => ws } : null),
  };
  assert.equal(boundRunForUrl(ctx, '/bizsim/projection?session=s1'), a);
  assert.equal(boundRunForUrl(ctx, '/bizsim/projection?run=/x'), null);
  assert.equal(boundRunForUrl(ctx, '/bizsim/projection?session=nope'), null);
});
