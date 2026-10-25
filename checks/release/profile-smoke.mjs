#!/usr/bin/env node
/**
 * Keyless clean-profile smoke: pack the current tree, install it into a
 * temporary DSH_HOME/web profile, and assert the BizSim rows compose.
 *
 * It never reads or writes the user's global DSH home and never starts a server.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pack = path.join(root, 'packages/bizsim-pack');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-profile-smoke-'));
const home = path.join(tmp, 'home');
const keep = process.argv.includes('--keep');

function run(file, args, env = {}, cwd = root) {
  return execFileSync(file, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 300000,
    env: { ...process.env, ...env },
  });
}

function dsh(args, env) {
  if (process.env.DSH_BIN) return run(process.env.DSH_BIN, args, env);
  return run(process.execPath, ['--import', 'tsx/esm', path.join(root, 'vendor/dsh/apps/cli/src/bin.ts'), ...args], env);
}

try {
  run('pnpm', ['pack', '--pack-destination', tmp], {}, pack);
  const tarball = path.join(tmp, `dsh-bizsim-pack-${JSON.parse(fs.readFileSync(path.join(pack, 'package.json'), 'utf8')).version}.tgz`);
  if (!fs.existsSync(tarball)) throw new Error(`pack did not produce ${tarball}`);
  const env = { DSH_HOME: home };
  dsh(['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], env);
  dsh(['plugin', '--profile', 'bizsim', 'add', `file:${tarball}`], env);
  const config = dsh(['--profile', 'bizsim', '--dump-config'], env);
  const required = ['preset-lead', 'preset-analyst', 'agent-team', 'tool-agent-team', 'bizsim-hitl-answerer'];
  const missing = required.filter((row) => !config.includes(`id: ${row}`) && !config.includes(`id: '${row}'`));
  if (missing.length > 0) throw new Error(`composed profile is missing: ${missing.join(', ')}`);
  process.stdout.write(`profile smoke: PASS (${required.length} rows, home=${home})\n`);
} finally {
  if (!keep) fs.rmSync(tmp, { recursive: true, force: true });
  else process.stdout.write(`profile smoke: kept ${tmp}\n`);
}
