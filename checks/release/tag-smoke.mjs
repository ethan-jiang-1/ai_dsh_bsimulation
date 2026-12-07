#!/usr/bin/env node
/**
 * Release-only tag smoke: extract the pack from a tag, pack it, install it into
 * a temporary profile, and prove the installed tag actually exposes `bsim`.
 *
 * Usage: node checks/release/tag-smoke.mjs <tag>
 * This is deliberately not part of `pnpm verify`: it needs git, pnpm and a DSH
 * checkout, and a wrong historical tag should be a release decision, not a gate
 * that keeps every working tree red.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeRunner } from './smoke-run.mjs';
import { readPackArchive } from './tag-archive.mjs';
import { assertSingleWriter } from './single-writer.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const tag = process.argv[2];
if (!tag) {
  console.error('usage: node checks/release/tag-smoke.mjs <tag>');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-tag-smoke-'));
const home = path.join(tmp, 'home');

const run = makeRunner(root);

function dsh(args, env) {
  if (process.env.DSH_BIN) return run(process.env.DSH_BIN, args, env);
  return run(process.execPath, ['--import', 'tsx/esm', path.join(root, 'vendor/dsh/apps/cli/src/bin.ts'), ...args], env);
}

try {
  const source = path.join(tmp, 'source');
  fs.mkdirSync(source, { recursive: true });
  const archive = readPackArchive(tag, { cwd: root });
  const extracted = spawnSync('tar', ['-x', '-C', source], { input: archive, encoding: 'utf8' });
  if (extracted.status !== 0) throw new Error(`git archive extract failed: ${String(extracted.stderr ?? '').trim()}`);
  const pack = path.join(source, 'packages/bizsim-pack');
  const manifest = JSON.parse(fs.readFileSync(path.join(pack, 'package.json'), 'utf8'));
  if (manifest.version !== tag.replace(/^v/, '')) throw new Error(`tag ${tag} has pack version ${manifest.version}`);
  if (String(manifest.main ?? '').startsWith('./lib/')) {
    run(process.execPath, [path.join(root, 'tools/build/pack.ts'), '--pack-dir', pack], {}, root);
  }

  run('pnpm', ['pack', '--pack-destination', tmp], {}, pack);
  const tarball = path.join(tmp, `${manifest.name}-${manifest.version}.tgz`);
  if (!fs.existsSync(tarball)) throw new Error(`pnpm pack from tag ${tag} produced no tarball`);

  const env = { DSH_HOME: home };
  dsh(['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], env);
  dsh(['plugin', '--profile', 'bizsim', 'add', `file:${tarball}`], env);
  const installed = path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack');
  const cli = path.join(installed, 'scripts/bsim/cli.mjs');
  if (!fs.existsSync(cli)) throw new Error(`tag ${tag} installed without scripts/bsim/cli.mjs`);
  const bp = path.join(tmp, 'single-writer-bp.md');
  fs.writeFileSync(bp, '# Test BP\n\nA minimal business plan for the installed-writer smoke.\n');
  assertSingleWriter({
    cli,
    workspace: path.join(tmp, 'single-writer-project'),
    bp,
    cwd: root,
  });
  const help = run(process.execPath, [cli, '--help']);
  if (!/bsim — BizSim run CLI|Usage:\s*bsim/.test(help)) throw new Error(`tag ${tag} bsim --help did not mount`);
  process.stdout.write(`tag smoke: PASS (${tag}, ${manifest.version})\n`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
