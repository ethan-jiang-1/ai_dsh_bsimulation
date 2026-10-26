#!/usr/bin/env node
/**
 * Release-only upgrade smoke: install an older pack, create a case, install the
 * current pack over it, and prove the old case is readable-but-fail-closed while
 * a new case works. The "older" pack is the current tree with a 0.0.9 version:
 * this exercises the upgrade mechanics and identity boundary, not a historical
 * feature set.
 *
 * Usage: node checks/release/upgrade-smoke.mjs [--keep]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pack = path.join(root, 'packages/bizsim-pack');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-upgrade-smoke-'));
const home = path.join(tmp, 'home');
const cases = path.join(tmp, 'cases');
const keep = process.argv.includes('--keep');

function run(file, args, env = {}, cwd = root) {
  return execFileSync(file, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 300000,
    env: { ...process.env, NODE_V8_COVERAGE: '', ...env },
  });
}

function result(file, args, env = {}, cwd = root) {
  return spawnSync(file, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 300000,
    env: { ...process.env, NODE_V8_COVERAGE: '', ...env },
  });
}

function dsh(args, env) {
  if (process.env.DSH_BIN) return run(process.env.DSH_BIN, args, env);
  return run(process.execPath, ['--import', 'tsx/esm', path.join(root, 'vendor/dsh/apps/cli/src/bin.ts'), ...args], env);
}

function setPackVersion(dir, version) {
  const manifestFile = path.join(dir, 'package.json');
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  manifest.version = version;
  fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
}

try {
  const oldPack = path.join(tmp, 'old-pack');
  fs.cpSync(pack, oldPack, {
    recursive: true,
    filter: (source) => !/[\\/]node_modules([\\/]|$)/.test(source) && !source.endsWith('.tgz'),
  });
  setPackVersion(oldPack, '0.0.9');
  run('pnpm', ['pack', '--pack-destination', tmp], {}, oldPack);
  run('pnpm', ['pack', '--pack-destination', tmp], {}, pack);
  const oldTarball = path.join(tmp, 'dsh-bizsim-pack-0.0.9.tgz');
  const currentManifest = JSON.parse(fs.readFileSync(path.join(pack, 'package.json'), 'utf8'));
  const currentTarball = path.join(tmp, `${currentManifest.name}-${currentManifest.version}.tgz`);
  for (const tarball of [oldTarball, currentTarball]) {
    if (!fs.existsSync(tarball)) throw new Error(`missing tarball ${tarball}`);
  }

  const env = { DSH_HOME: home };
  dsh(['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], env);
  dsh(['plugin', '--profile', 'bizsim', 'add', `file:${oldTarball}`], env);
  const installed = path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack');
  const cli = path.join(installed, 'scripts/bsim/cli.mjs');
  if (!fs.existsSync(cli)) throw new Error('old install has no bsim CLI');
  fs.mkdirSync(cases, { recursive: true });
  const oldCase = path.join(cases, 'case-old');
  run(process.execPath, [cli, 'init', oldCase, '--bp', path.join(root, 'tests/fixtures/bp/sample.md'), '--type', 'quick_review']);
  const oldDigest = JSON.parse(fs.readFileSync(path.join(oldCase, 'state.json'), 'utf8')).agent_pack.digest;

  dsh(['plugin', '--profile', 'bizsim', 'add', `file:${currentTarball}`], env);
  const installedVersion = JSON.parse(fs.readFileSync(path.join(installed, 'package.json'), 'utf8')).version;
  if (installedVersion !== currentManifest.version) {
    throw new Error(`upgrade installed ${installedVersion}, expected ${currentManifest.version}`);
  }
  const doctor = run(process.execPath, [
    cli, 'doctor', '--home', home, '--profile', 'bizsim', '--no-port',
    '--dsh', path.join(root, 'vendor/dsh/apps/cli/src/bin.ts'),
  ]);
  if (!/doctor: PASS/.test(doctor)) throw new Error(`doctor after upgrade did not PASS:\n${doctor}`);

  const oldStatus = result(process.execPath, [cli, 'status', oldCase]);
  if (oldStatus.status !== 0) throw new Error(`old case status failed: ${oldStatus.stderr}`);
  if (!/agent pack mismatch/.test(oldStatus.stderr)) throw new Error('old case did not warn about pack mismatch');
  const oldState = JSON.parse(fs.readFileSync(path.join(oldCase, 'state.json'), 'utf8'));
  if (oldState.agent_pack.digest !== oldDigest) throw new Error('old case identity was rewritten during upgrade');
  const advance = result(process.execPath, [cli, 'advance', oldCase, '--to', 'framed']);
  if (advance.status !== 2 || !/agent pack mismatch/.test(advance.stderr)) {
    throw new Error(`old case did not fail closed: ${advance.status} ${advance.stderr}`);
  }

  const newCase = path.join(cases, 'case-new');
  run(process.execPath, [cli, 'init', newCase, '--bp', path.join(root, 'tests/fixtures/bp/sample.md'), '--type', 'quick_review']);
  const newState = JSON.parse(fs.readFileSync(path.join(newCase, 'state.json'), 'utf8'));
  if (newState.agent_pack.version !== currentManifest.version) throw new Error('new case did not record the upgraded pack');
  const status = result(process.execPath, [cli, 'status', newCase]);
  if (status.status !== 0 || !status.stdout.includes('case-new')) throw new Error('new case is not readable');
  process.stdout.write(`upgrade smoke: PASS (0.0.9 -> ${currentManifest.version}, old case read-only, new case ok)\n`);
} finally {
  if (!keep) fs.rmSync(tmp, { recursive: true, force: true });
  else process.stdout.write(`upgrade smoke: kept ${tmp}\n`);
}
