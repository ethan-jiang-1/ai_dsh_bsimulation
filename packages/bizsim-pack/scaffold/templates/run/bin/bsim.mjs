#!/usr/bin/env node
// Cross-platform run-local resolver. The POSIX `bin/bsim` shell wrapper stays
// for direct `./bin/bsim`; Windows uses `bin\bsim.cmd`, which calls this file.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const fail = (message) => {
  console.error(`bsim: ${message}`);
  process.exit(127);
};
const viaNode = (branch, cli) => {
  if (args[0] === '--which') {
    process.stdout.write(`bsim: branch=${branch} cli=${cli}\n`);
    process.exit(0);
  }
  const result = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit' });
  process.exit(result.status ?? 1);
};

// BSIM_PACK may name a checkout; otherwise discover the pack installed in a
// profile under this DSH home. The branch name stays BSIM_PACK.
function installedPack() {
  const home = process.env.DSH_HOME;
  if (!home) return null;
  const profiles = path.join(home, 'profiles');
  let names = [];
  try {
    names = fs.readdirSync(profiles);
  } catch {
    return null;
  }
  names.sort((a, b) => (a === 'bizsim' ? -1 : b === 'bizsim' ? 1 : a.localeCompare(b)));
  for (const name of names) {
    const dir = path.join(profiles, name, 'node_modules', 'dsh-bizsim-pack');
    if (fs.existsSync(path.join(dir, 'scripts/bsim/cli.mjs'))) return dir;
  }
  return null;
}

const requested = process.env.BSIM_PACK ?? installedPack();
if (requested) {
  const cli = path.join(requested, 'scripts/bsim/cli.mjs');
  if (!fs.existsSync(cli)) fail(`BSIM_PACK points at ${requested}, but scripts/bsim/cli.mjs is missing`);
  viaNode('BSIM_PACK', cli);
}

const extensions = process.platform === 'win32' ? ['.cmd', '.exe', ''] : [''];
const isCaseBin = (dir) => fs.existsSync(path.join(dir, '..', 'state.json'))
  && fs.existsSync(path.join(dir, 'bsim.mjs'));
for (const dir of String(process.env.PATH ?? '').split(path.delimiter)) {
  if (!dir) continue;
  if (path.resolve(dir) === path.resolve(here)) continue;
  // Another case's bin is a resolver too; chaining two of them can cycle.
  if (isCaseBin(path.resolve(dir))) continue;
  for (const extension of extensions) {
    const candidate = path.join(dir, `bsim${extension}`);
    if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) continue;
    if (path.resolve(candidate) === path.resolve(here, 'bsim')) continue;
    if (args[0] === '--which') {
      process.stdout.write(`bsim: branch=PATH cli=${candidate}\n`);
      process.exit(0);
    }
    const result = spawnSync(candidate, args, {
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    if (result.error) fail(`cannot run ${candidate}: ${result.error.message}`);
    process.exit(result.status ?? 1);
  }
}

// Last resort, and only after PATH: a moved run inside a checkout that holds the
// pack. The POSIX wrapper has the same order; keep the two in step.
const repoCli = path.resolve(here, '../../..', 'packages/bizsim-pack/scripts/bsim/cli.mjs');
if (fs.existsSync(repoCli)) viaNode('REPO_FALLBACK', repoCli);

fail('no pack found; set BSIM_PACK, install the pack into a profile under DSH_HOME, or put bsim on PATH');
