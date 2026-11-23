import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';
import { packRoot } from '../../packages/bizsim-pack/src/lib/paths.mjs';
import { BP, tempDir } from '../helpers/paths.mjs';
import { bsim as runBsim, CLI } from '../helpers/run.mjs';

function bsim(args, env = {}) {
  return runBsim(args, { DSH_HOME: '', ...env });
}
function tmp() {
  return tempDir('bsim-adopt-');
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

test('a failed adopt leaves a fresh workspace without runs', () => {
  const base = tmp();
  const run = makeRun(base);
  // A file the copy filter removes makes verification fail after the run set
  // is already created; the failed command must not leave `runs/.gitignore`.
  fs.writeFileSync(path.join(run, '.bsim.lock'), 'held\n', 'utf8');
  const ws = path.join(base, 'project');
  fs.mkdirSync(ws);
  const failed = bsim(['adopt', run, '--workspace', ws]);
  assert.equal(failed.status, 2);
  assert.match(failed.stderr, /copy verification failed/);
  assert.equal(fs.existsSync(path.join(ws, 'runs')), false);
  assert.ok(fs.existsSync(run), 'a failed copy keeps the source');

  const movedWs = path.join(base, 'project-move');
  fs.mkdirSync(movedWs);
  const moved = bsim(['adopt', run, '--workspace', movedWs, '--move']);
  assert.equal(moved.status, 2);
  assert.ok(fs.existsSync(run), 'a failed --move keeps the source');
  assert.equal(fs.existsSync(path.join(movedWs, 'runs')), false);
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

test('adopt refuses a workspace inside the pack', () => {
  const base = tmp();
  const copy = path.join(base, 'pack');
  fs.cpSync(packRoot(), copy, { recursive: true });
  const run = makeRun(base);
  const cli = path.join(copy, 'scripts', 'bsim', 'cli.mjs');
  const env = { ...process.env, DSH_HOME: '', BSIM_HOME: '' };
  const refused = spawnSync(process.execPath, [cli, 'adopt', run, '--workspace', copy], { encoding: 'utf8', env });
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /inside the pack/);
  assert.equal(fs.existsSync(path.join(copy, 'runs')), false, 'a refused adopt must not create a run set in the pack');
  assert.ok(fs.existsSync(run), 'a copy adopt keeps the source');

  const moved = spawnSync(process.execPath, [cli, 'adopt', run, '--workspace', copy, '--move'], { encoding: 'utf8', env });
  assert.notEqual(moved.status, 0);
  assert.ok(fs.existsSync(run), 'a refused --move must not delete the source');
  assert.equal(fs.existsSync(path.join(copy, 'runs')), false);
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

test('adopt with no positional is a usage error, not a cwd guess', () => {
  const result = bsim(['adopt']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /missing <caseDir>/);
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

test('adopt refuses a symlink in the source case', () => {
  const base = tmp();
  const run = makeRun(base);
  const secret = path.join(base, 'secret.txt');
  fs.writeFileSync(secret, 'secret\n', 'utf8');
  fs.symlinkSync(secret, path.join(run, 'logs', 'leak.txt'));
  const ws = path.join(base, 'project');
  fs.mkdirSync(ws);
  const result = bsim(['adopt', run, '--workspace', ws]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /symlink/);
  assert.equal(fs.existsSync(path.join(ws, 'runs')), false, 'a refused symlink copy left a run set');
  assert.ok(fs.existsSync(run), 'the source stays intact');
});

test('a missing caseDir is a usage error even inside a run', () => {
  const base = tmp();
  const run = makeRun(base);
  const ws = path.join(base, 'project');
  fs.mkdirSync(ws);
  const env = { ...process.env, DSH_HOME: '', BSIM_HOME: '', BSIM_WORKSPACE: '' };
  const result = spawnSync(process.execPath, [CLI, 'adopt', '--workspace', ws, '--move'], { cwd: run, encoding: 'utf8', env });
  assert.equal(result.status, 2, result.stdout + result.stderr);
  assert.match(result.stderr, /missing <caseDir>|missing run directory/);
  assert.ok(fs.existsSync(run), 'the source run is not deleted');
});

test('adopt refuses a symlinked target workspace/runs parent and a symlinked source', () => {
  const base = tmp();
  const run = makeRun(base);
  const outside = path.join(base, 'outside');
  fs.mkdirSync(path.join(outside, 'runs'), { recursive: true });
  const linkWs = path.join(base, 'link-ws');
  fs.symlinkSync(outside, linkWs, 'dir');

  const refusedParent = bsim(['adopt', run, '--workspace', linkWs]);
  assert.notEqual(refusedParent.status, 0);
  assert.match(refusedParent.stderr, /symlink/i);
  assert.deepEqual(fs.readdirSync(path.join(outside, 'runs')), []);
  assert.ok(fs.existsSync(run), 'source stays intact');

  const linkSource = path.join(base, 'link-source');
  fs.symlinkSync(run, linkSource, 'dir');
  const realWs = path.join(base, 'real-ws');
  fs.mkdirSync(realWs);
  const refusedSource = bsim(['adopt', linkSource, '--workspace', realWs]);
  assert.notEqual(refusedSource.status, 0);
  assert.match(refusedSource.stderr, /symlink/i);
  assert.equal(fs.existsSync(path.join(realWs, 'runs')), false);
});

test('adopt refuses when target workspace is inside source case', () => {
  const base = tmp();
  const run = makeRun(base);
  const subWs = path.join(run, 'subws');
  fs.mkdirSync(subWs, { recursive: true });

  const copyResult = bsim(['adopt', run, '--workspace', subWs, '--slug', 'self']);
  assert.equal(copyResult.status, 2);
  assert.match(copyResult.stderr, /target is inside the source/);
  assert.equal(fs.existsSync(path.join(subWs, 'runs')), false, 'refused adopt must not create subws/runs');
  assert.ok(fs.existsSync(path.join(run, 'state.json')), 'source stays intact');

  const moveResult = bsim(['adopt', run, '--workspace', subWs, '--slug', 'self', '--move']);
  assert.equal(moveResult.status, 2);
  assert.match(moveResult.stderr, /target is inside the source/);
  assert.equal(fs.existsSync(path.join(subWs, 'runs')), false);
  assert.ok(fs.existsSync(path.join(run, 'state.json')), 'source stays intact on --move');
});

