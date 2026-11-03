#!/usr/bin/env node
/**
 * Windows data-path canary. Runs only on win32; on other platforms it reports
 * SKIP so a macOS/Linux preflight does not claim Windows coverage.
 *
 * It uses the fake DSH wrapper (version/profile/plugin add) so it needs no
 * built host and no model. It exercises a setup path with spaces and Unicode,
 * doctor --data, init/status/list/index, migrate-case, clean, and the case-local
 * Node resolver. The GitHub Actions windows job runs this file directly.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeFakeDsh } from '../../tests/helpers/fake-dsh.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pack = path.join(root, 'packages/bizsim-pack');
const cli = path.join(pack, 'scripts/bsim/cli.mjs');
const bp = path.join(root, 'tests/fixtures/bp/sample.md');

if (process.platform !== 'win32') {
  process.stdout.write(`windows canary: SKIP (platform=${process.platform}; run on windows-latest)\n`);
  process.exit(0);
}

function run(args, env = {}) {
  return execFileSync(process.execPath, [cli, ...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 180000,
    env: { ...process.env, NODE_V8_COVERAGE: '', ...env },
  });
}

function read(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-windows-'));
const home = path.join(tmp, 'home with space');
const workspace = path.join(tmp, 'project 空格');
fs.mkdirSync(workspace, { recursive: true });
try {
  const dsh = makeFakeDsh(tmp, pack);
  const dshEnv = { ...process.env, DSH_HOME: home };
  execFileSync(dsh, ['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], { cwd: root, env: dshEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  execFileSync(dsh, ['plugin', '--profile', 'bizsim', 'add', `file:${pack}`], { cwd: root, env: dshEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  const setup = JSON.parse(run(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh, '--json']));
  if (path.resolve(setup.workspace.path) !== fs.realpathSync(workspace)) throw new Error(`setup recorded ${setup.workspace?.path}`);
  if (!fs.existsSync(path.join(home, 'bizsim/setup.json'))) throw new Error('setup record missing');

  const doctor = JSON.parse(run(['doctor', '--home', home, '--profile', 'bizsim', '--dsh', dsh, '--no-port', '--data', '--json']));
  if (!doctor.ok) throw new Error(`doctor failed: ${JSON.stringify(doctor.checks)}`);
  if (!Array.isArray(doctor.data) || !doctor.data.some((row) => row.id === 'run-set')) {
    throw new Error('doctor --data inventory missing');
  }

  run(['init', '--workspace', workspace, '--slug', 'windows', '--bp', bp, '--type', 'quick_review']);
  const caseDir = path.join(workspace, 'runs', 'case-windows');
  const status = run(['status', caseDir]);
  if (!status.includes('case-windows')) throw new Error('status did not name the case');
  const listed = run(['list'], { DSH_HOME: home, BSIM_CASES: '' });
  if (!listed.includes('case-windows')) throw new Error('list did not use the setup root');
  run(['index', '--workspace', workspace]);

  const local = execFileSync(process.execPath, [path.join(caseDir, 'bin/bsim.mjs'), 'status', caseDir], {
    cwd: caseDir,
    encoding: 'utf8',
    env: { ...process.env, BSIM_PACK: pack },
  });
  if (!local.includes('case-windows')) throw new Error('case-local Node resolver failed');
  if (!fs.existsSync(path.join(caseDir, 'bin/bsim.cmd'))) throw new Error('case-local cmd shim missing');

  const target = path.join(workspace, 'runs', 'case-migrated');
  const migrated = JSON.parse(run(['migrate-case', caseDir, target]));
  if (migrated.run_id !== 'case-migrated' || migrated.session_id !== null) throw new Error('migrate-case identity is wrong');
  if (!fs.existsSync(path.join(caseDir, 'state.json'))) throw new Error('migrate-case moved the source');

  run(['clean', '--home', home, '--profile', 'bizsim', '--yes']);
  if (fs.existsSync(path.join(home, 'bizsim/setup.json'))) throw new Error('clean did not remove the record');
  if (!fs.existsSync(path.join(caseDir, 'state.json'))) throw new Error('clean removed a case');
  process.stdout.write('windows canary: PASS (spaces/Unicode, setup/doctor --data, list/index, local resolver, migrate, clean)\n');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
