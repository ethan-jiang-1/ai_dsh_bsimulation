import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { bsim, ROOT } from '../helpers/run.mjs';

const PACK = path.join(ROOT, 'packages/bizsim-pack');
const posix = process.platform !== 'win32';

/**
 * A run created by the real init, inside a tree that also holds a pack checkout —
 * the shape a dev run has, and the shape that made the two resolvers disagree.
 */
function repoShapedRun() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-resolver-'));
  const workspace = path.join(root, 'project');
  fs.mkdirSync(path.join(workspace, 'packages'), { recursive: true });
  const link = path.join(workspace, 'packages', 'bizsim-pack');
  fs.symlinkSync(PACK, link, 'dir');
  const created = bsim(['init', '--workspace', workspace, '--slug', 'probe', '--bp', path.join(ROOT, 'tests/fixtures/bp/sample.md'), '--type', 'quick_review']);
  assert.equal(created.status, 0, created.stderr);
  return { root, run: path.join(workspace, 'runs/case-probe') };
}

function stubBin(root) {
  const dir = path.join(root, 'stubbin');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'bsim');
  fs.writeFileSync(file, '#!/usr/bin/env sh\necho "STUB-PACK $*"\n', { mode: 0o755 });
  return dir;
}

/** Run one resolver with a controlled PATH; returns its single output line. */
function resolve(run, resolver, { pathPrefix = '', bsimPack = '', dshHome = '' } = {}) {
  const env = {
    ...process.env,
    DSH_HOME: dshHome,
    PATH: [pathPrefix, '/usr/bin', '/bin', '/usr/local/bin'].filter(Boolean).join(path.delimiter),
    BSIM_PACK: bsimPack,
  };
  const command = resolver === 'shell'
    ? [path.join(run, 'bin/bsim'), ['--which']]
    : [process.execPath, [path.join(run, 'bin/bsim.mjs'), '--which']];
  const result = spawnSync(command[0], command[1], { encoding: 'utf8', env });
  assert.equal(result.status, 0, `${resolver} --which failed: ${result.stderr}`);
  const lines = result.stdout.trim().split('\n');
  assert.equal(lines.length, 1, `${resolver} --which printed ${lines.length} lines`);
  const match = /^bsim: branch=([A-Z_]+) cli=(.+)$/.exec(lines[0]);
  assert.ok(match, `${resolver} --which line is not the contract: ${lines[0]}`);
  return { branch: match[1], cli: match[2] };
}

test('both resolvers name the same branch for each condition', { skip: !posix }, () => {
  const { root, run } = repoShapedRun();
  const stub = stubBin(root);

  for (const condition of [
    { name: 'PATH', options: { pathPrefix: stub }, expected: 'PATH' },
    { name: 'REPO_FALLBACK', options: {}, expected: 'REPO_FALLBACK' },
    { name: 'BSIM_PACK', options: { pathPrefix: stub, bsimPack: PACK }, expected: 'BSIM_PACK' },
  ]) {
    const fromShell = resolve(run, 'shell', condition.options);
    const fromMjs = resolve(run, 'mjs', condition.options);
    assert.equal(fromShell.branch, condition.expected, `shell branch for ${condition.name}`);
    assert.equal(fromMjs.branch, fromShell.branch, `the two resolvers disagree for ${condition.name}`);
    // The paths can differ by a symlinked prefix (/var vs /private/var); the file must not.
    assert.equal(fs.realpathSync(fromMjs.cli), fs.realpathSync(fromShell.cli), `different file for ${condition.name}`);
  }
});

test('an installed pack is discovered under DSH_HOME before PATH', { skip: !posix }, () => {
  const { root, run } = repoShapedRun();
  const stub = stubBin(root);
  const home = path.join(root, 'home');
  const installed = path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack');
  fs.mkdirSync(path.join(installed, 'scripts/bsim'), { recursive: true });
  fs.writeFileSync(path.join(installed, 'package.json'), '{"name":"dsh-bizsim-pack","version":"0.0.0"}\n');
  fs.writeFileSync(path.join(installed, 'scripts/bsim/cli.mjs'), '#!/usr/bin/env node\n');
  const resolved = resolve(run, 'shell', { pathPrefix: stub, dshHome: home });
  assert.equal(resolved.branch, 'BSIM_PACK');
  assert.equal(fs.realpathSync(resolved.cli), fs.realpathSync(path.join(installed, 'scripts/bsim/cli.mjs')));
});

test('PATH wins over the repository fallback', { skip: !posix }, () => {
  const { root, run } = repoShapedRun();
  const stub = stubBin(root);
  const resolved = resolve(run, 'shell', { pathPrefix: stub });
  assert.equal(resolved.branch, 'PATH');
  assert.equal(resolved.cli, path.join(stub, 'bsim'));
});

test('the CLI answers DIRECT when nothing resolved it', () => {
  const result = spawnSync(process.execPath, [path.join(PACK, 'scripts/bsim/cli.mjs'), '--which'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout.trim(), /^bsim: branch=DIRECT cli=.+cli\.mjs$/);
});

test('--which reads no run and creates no file', { skip: !posix }, () => {
  const { run } = repoShapedRun();
  const before = fs.readdirSync(run).sort();
  resolve(run, 'shell', { bsimPack: PACK });
  resolve(run, 'mjs', { bsimPack: PACK });
  assert.deepEqual(fs.readdirSync(run).sort(), before);
});
