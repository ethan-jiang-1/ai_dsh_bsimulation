import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PACK = path.join(ROOT, 'packages/bizsim-pack');

function run(command, args, env, cwd = ROOT) {
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8', timeout: 180000 });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${path.basename(command)} ${args.join(' ')} failed (${result.status})\n${result.stdout ?? ''}\n${result.stderr ?? ''}`);
  }
  return result;
}

test('the packed tarball installs into a clean profile and exposes bsim', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-entry-'));
  const home = path.join(tmp, 'home');
  try {
    run('pnpm', ['pack', '--pack-destination', tmp], process.env, PACK);
    const manifest = JSON.parse(fs.readFileSync(path.join(PACK, 'package.json'), 'utf8'));
    const tarball = path.join(tmp, `${manifest.name}-${manifest.version}.tgz`);
    assert.ok(fs.existsSync(tarball), `pack did not produce ${tarball}`);

    const source = process.env.DSH_BIN ? [] : ['--import', 'tsx/esm', path.join(ROOT, 'vendor/dsh/apps/cli/src/bin.ts')];
    const dsh = (args) => run(
      process.env.DSH_BIN ?? process.execPath,
      [...source, ...args],
      { ...process.env, DSH_HOME: home },
    );
    dsh(['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config']);
    dsh(['plugin', '--profile', 'bizsim', 'add', `file:${tarball}`]);

    const installed = path.join(home, 'profiles/bizsim/node_modules', manifest.name);
    const cli = path.join(installed, 'scripts/bsim/cli.mjs');
    assert.ok(fs.existsSync(cli), 'installed tarball has no bsim CLI');
    const help = run(process.execPath, [cli, '--help'], { ...process.env, DSH_HOME: home });
    assert.match(help.stdout, /Usage:\s*bsim|bsim — BizSim run CLI/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
