#!/usr/bin/env node
/**
 * Release-only canary: install into a home that already looks like a user's DSH
 * home, then prove the pack only touched its new profile/setup paths.
 *
 * The canary files (credentials, settings, session, workspace, existing profile)
 * must be byte-identical before/after. It never touches the real user global home.
 *
 * Usage: node checks/release/home-canary-smoke.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pack = path.join(root, 'packages/bizsim-pack');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-home-canary-'));
const home = path.join(tmp, 'home');
const user = path.join(tmp, 'user');
const cases = path.join(tmp, 'cases');
fs.mkdirSync(home, { recursive: true });
fs.mkdirSync(user, { recursive: true });
fs.mkdirSync(cases, { recursive: true });

function run(file, args, env = {}, cwd = root) {
  return execFileSync(file, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 300000,
    env: { ...process.env, NODE_V8_COVERAGE: '', ...env },
  });
}

const wrapper = path.join(tmp, 'dsh.mjs');
const cli = path.join(root, 'vendor/dsh/apps/cli/src/bin.ts');
fs.writeFileSync(wrapper, `#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
const result = spawnSync(process.execPath, ['--import', 'tsx/esm', ${JSON.stringify(cli)}, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(result.status ?? 1);
`, 'utf8');
const env = { DSH_HOME: home, HOME: user };

function snapshot() {
  const map = new Map();
  const walk = (dir, rel = '') => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      const key = path.posix.join(rel, entry.name);
      if (entry.isDirectory()) walk(abs, key);
      else map.set(key, crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex'));
    }
  };
  walk(home, 'home');
  walk(path.join(user, '.dsh'), 'user/.dsh');
  return map;
}

function allowed(key) {
  return key.startsWith('home/profiles/bizsim/')
    || key === 'home/bizsim/setup.json'
    || key === 'home/workspace-documents'
    || key.startsWith('home/workspace-documents/');
}

try {
  run(process.execPath, [wrapper, '--profile', 'userprof', '--from-default-profile', 'web', '--dump-config'], env);
  fs.writeFileSync(path.join(home, '.credentials.yaml'), 'api-key: CANARY-DO-NOT-COPY\n', { mode: 0o600 });
  fs.writeFileSync(path.join(home, 'settings.canary.json'), 'settings canary\n');
  fs.mkdirSync(path.join(home, 'sessions/canary-session'), { recursive: true });
  fs.writeFileSync(path.join(home, 'sessions/canary-session/canary.txt'), 'session canary\n');
  fs.mkdirSync(path.join(home, 'workspace-documents'), { recursive: true });
  fs.writeFileSync(path.join(home, 'workspace-documents/canary.txt'), 'workspace canary\n');
  fs.writeFileSync(path.join(home, 'profiles/userprof/CANARY.txt'), 'profile canary\n');
  fs.mkdirSync(path.join(user, '.dsh'), { recursive: true });
  fs.writeFileSync(path.join(user, '.dsh/GLOBAL_CANARY.txt'), 'global canary\n');

  const before = snapshot();
  run('pnpm', ['pack', '--pack-destination', tmp], {}, pack);
  const version = JSON.parse(fs.readFileSync(path.join(pack, 'package.json'), 'utf8')).version;
  const tarball = path.join(tmp, `dsh-bizsim-pack-${version}.tgz`);
  run(process.execPath, [wrapper, '--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], env);
  run(process.execPath, [wrapper, 'plugin', '--profile', 'bizsim', 'add', `file:${tarball}`], env);
  run(process.execPath, [
    path.join(pack, 'scripts/bsim/cli.mjs'), 'setup',
    '--home', home, '--workspace', cases, '--dsh', wrapper,
  ], env, root);

  const after = snapshot();
  for (const [key, digest] of before) {
    if (after.has(key) && after.get(key) !== digest) throw new Error(`existing canary changed: ${key}`);
    if (!after.has(key)) throw new Error(`existing canary removed: ${key}`);
  }
  for (const [key] of after) {
    if (!before.has(key) && !allowed(key)) throw new Error(`unexpected new path: ${key}`);
  }

  for (const file of fs.readdirSync(home, { recursive: true })) {
    const abs = path.join(home, String(file));
    if (!fs.statSync(abs).isFile()) continue;
    if (fs.readFileSync(abs, 'utf8').includes('CANARY-DO-NOT-COPY') && !abs.endsWith('.credentials.yaml')) {
      throw new Error(`credential canary copied to ${abs}`);
    }
  }

  const installedBsim = path.join(home, `profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs`);
  run(process.execPath, [installedBsim, 'init', '--workspace', cases, '--slug', 'canary', '--bp', path.join(root, 'tests/fixtures/bp/sample.md'), '--type', 'quick_review']);
  if (!fs.existsSync(path.join(cases, 'runs/case-canary/state.json'))) throw new Error('run was not created outside the home');
  const afterInit = snapshot();
  for (const [key, digest] of after) {
    if (afterInit.has(key) && afterInit.get(key) !== digest) throw new Error(`install changed after init: ${key}`);
    if (!afterInit.has(key)) throw new Error(`install removed after init: ${key}`);
  }

  run(process.execPath, [installedBsim, 'uninstall', '--home', home, '--profile', 'bizsim'], env, root);
  if (fs.existsSync(path.join(home, 'bizsim/setup.json'))) throw new Error('uninstall left setup.json');
  run(process.execPath, [wrapper, 'plugin', '--profile', 'bizsim', 'remove', 'dsh-bizsim-pack'], env);
  if (!fs.existsSync(path.join(cases, 'runs/case-canary/state.json'))) throw new Error('uninstall removed the case');
  process.stdout.write(`home canary: PASS (existing home untouched, no credential copy, case kept)\n`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
