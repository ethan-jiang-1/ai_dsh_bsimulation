import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const CLI = path.join('packages', 'bizsim-pack', 'scripts', 'bsim', 'cli.mjs');
function bsim(args, env = {}) {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, DSH_HOME: '', ...env } });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}
function tmp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-init-'));
  test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('init creates the run under <workspace>/runs with marker and gitignore', () => {
  const base = tmp();
  const ws = path.join(base, 'project');
  fs.mkdirSync(ws);
  const bp = path.join(base, 'bp.md');
  fs.writeFileSync(bp, '# bp\n');
  const result = bsim(['init', '--workspace', ws, '--slug', 'first', '--bp', bp, '--type', 'quick_review', '--question', 'q']);
  assert.equal(result.status, 0, result.stderr);
  const run = path.join(ws, 'runs', 'case-first');
  assert.ok(fs.existsSync(path.join(run, 'state.json')));
  assert.equal(fs.readFileSync(path.join(ws, 'runs', '.gitignore'), 'utf8'), '*\n');
  assert.ok(fs.existsSync(path.join(ws, 'runs', '.bizsim.json')));
});

test('init refuses a taken slug and a missing workspace', () => {
  const base = tmp();
  const ws = path.join(base, 'project');
  fs.mkdirSync(ws);
  const bp = path.join(base, 'bp.md');
  fs.writeFileSync(bp, '# bp\n');
  assert.equal(bsim(['init', '--workspace', ws, '--slug', 'dup', '--bp', bp, '--type', 'quick_review']).status, 0);
  assert.notEqual(bsim(['init', '--workspace', ws, '--slug', 'dup', '--bp', bp, '--type', 'quick_review']).status, 0);
  assert.notEqual(bsim(['init', '--workspace', path.join(base, 'nope'), '--bp', bp, '--type', 'quick_review']).status, 0);
});

test('init refuses a workspace inside the DSH home', () => {
  const home = tmp();
  const ws = path.join(home, 'project');
  fs.mkdirSync(ws);
  const bp = path.join(home, 'bp.md');
  fs.writeFileSync(bp, '# bp\n');
  const result = bsim(['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review'], { DSH_HOME: home });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /inside the DSH home/);
});

test('the positional form still works but warns', () => {
  const base = tmp();
  const run = path.join(base, 'case-legacy');
  const bp = path.join(base, 'bp.md');
  fs.writeFileSync(bp, '# bp\n');
  const result = bsim(['init', run, '--bp', bp, '--type', 'quick_review']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /deprecated/);
  assert.ok(fs.existsSync(path.join(run, 'state.json')));
});
