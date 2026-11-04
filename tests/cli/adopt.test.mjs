import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';
import { BP } from '../helpers/paths.mjs';

const CLI = path.join('packages', 'bizsim-pack', 'scripts', 'bsim', 'cli.mjs');
function bsim(args, env = {}) {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, DSH_HOME: '', ...env } });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}
function tmp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-adopt-'));
  test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function hashTree(dir) {
  const hash = crypto.createHash('sha256');
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(d, entry.name);
      hash.update(path.relative(dir, full));
      if (entry.isDirectory()) walk(full);
      else hash.update(fs.readFileSync(full));
    }
  };
  walk(dir);
  return hash.digest('hex');
}
function makeRun(base, name = 'case-old') {
  const run = path.join(base, name);
  initRun({ runDir: run, bpPath: BP, runType: 'quick_review', question: 'q' });
  return run;
}

test('adopt copies into <workspace>/runs and leaves the source untouched', () => {
  const base = tmp();
  const run = makeRun(base);
  const before = hashTree(run);
  const ws = path.join(base, 'project');
  fs.mkdirSync(ws);
  const result = bsim(['adopt', run, '--workspace', ws]);
  assert.equal(result.status, 0, result.stderr);
  const target = path.join(ws, 'runs', 'case-old');
  assert.ok(fs.existsSync(path.join(target, 'state.json')));
  assert.equal(fs.readFileSync(path.join(target, 'logs', 'migration.json'), 'utf8').includes(run), true);
  assert.equal(hashTree(run), before, 'source changed by a copy adopt');
  assert.ok(fs.existsSync(run), 'copy must keep the source');
});

test('adopt refuses an occupied target and a non-run source', () => {
  const base = tmp();
  const run = makeRun(base);
  const ws = path.join(base, 'project');
  fs.mkdirSync(path.join(ws, 'runs', 'case-old'), { recursive: true });
  assert.notEqual(bsim(['adopt', run, '--workspace', ws]).status, 0);
  const empty = path.join(base, 'empty');
  fs.mkdirSync(empty);
  assert.notEqual(bsim(['adopt', empty, '--workspace', ws]).status, 0);
});

test('adopt --move removes the source after verifying the copy', () => {
  const base = tmp();
  const run = makeRun(base);
  const ws = path.join(base, 'project');
  fs.mkdirSync(ws);
  const result = bsim(['adopt', run, '--workspace', ws, '--move']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.existsSync(run), false);
  assert.ok(fs.existsSync(path.join(ws, 'runs', 'case-old', 'state.json')));
});

test('adopt refuses a workspace inside the DSH home', () => {
  const home = tmp();
  const run = makeRun(tmp());
  const inside = path.join(home, 'project');
  fs.mkdirSync(inside);
  const result = bsim(['adopt', run, '--workspace', inside], { DSH_HOME: home });
  assert.notEqual(result.status, 0);
});

test('adopt names a missing workspace, a bad slug, and an absent source', () => {
  const base = tmp();
  const run = makeRun(base);
  const ws = path.join(base, 'project');
  fs.mkdirSync(ws);
  assert.match(bsim(['adopt', run]).stderr, /missing --workspace/);
  assert.match(bsim(['adopt', run, '--workspace', ws, '--slug', 'Bad Slug']).stderr, /slug must match/);
  assert.match(bsim(['adopt', path.join(base, 'nope'), '--workspace', ws]).stderr, /case not found/);
});

test('adopt with no positional resolves the current directory and refuses it', () => {
  assert.match(bsim(['adopt']).stderr, /is not a run bundle/);
});

test('adopt accepts an explicit slug', () => {
  const base = tmp();
  const run = makeRun(base);
  const ws = path.join(base, 'project');
  fs.mkdirSync(ws);
  const result = bsim(['adopt', run, '--workspace', ws, '--slug', 'renamed']);
  assert.equal(result.status, 0, result.stderr);
  const target = path.join(ws, 'runs', 'case-renamed');
  assert.ok(fs.existsSync(path.join(target, 'state.json')));
  assert.ok(fs.existsSync(run), 'copy must keep the source');
});

test('adopt refuses a source that is already the target', () => {
  const base = tmp();
  const ws = path.join(base, 'project');
  const run = path.join(ws, 'runs', 'case-old');
  fs.mkdirSync(path.dirname(run), { recursive: true });
  initRun({ runDir: run, bpPath: BP, runType: 'quick_review', question: 'q' });
  const result = bsim(['adopt', run, '--workspace', ws]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /target already exists/);
  assert.ok(fs.existsSync(path.join(run, 'state.json')), 'the source stays intact');
});
