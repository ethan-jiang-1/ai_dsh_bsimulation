#!/usr/bin/env node
// Cross-platform run-local resolver. The POSIX `bin/bsim` wrapper keeps the
// BSIM_PACK fast path and delegates here; Windows uses `bin\bsim.cmd`, which
// calls this file. One resolver: select the pack the case records, from
// installed locations only, and never a checkout layout.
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
const viaNode = (branch, cli, note = '') => {
  if (args[0] === '--which') {
    process.stdout.write(`bsim: branch=${branch}${note} cli=${cli}\n`);
    process.exit(0);
  }
  const result = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit' });
  process.exit(result.status ?? 1);
};

/** The pack version(s) this case accepts in state.json: pack_accept overrides created_with once accepted. */
function recordedVersions() {
  try {
    const state = JSON.parse(fs.readFileSync(path.resolve(here, '..', 'state.json'), 'utf8'));
    const versions = [];
    const accepted = typeof state?.pack_accept?.version === 'string' ? state.pack_accept.version.trim() : '';
    if (accepted) versions.push(accepted);
    const match = /^dsh-bizsim-pack@(\S+)$/.exec(String(state?.created_with ?? ''));
    if (match && !versions.includes(match[1])) versions.push(match[1]);
    return versions;
  } catch {
    return [];
  }
}

/**
 * The packs installed in profiles under this DSH home. The case's recorded
 * version decides; profile enumeration order never does. A record no installed
 * pack matches is a refusal, not a silent downgrade.
 */
function installedPacks() {
  const home = process.env.DSH_HOME;
  if (!home) return [];
  let names = [];
  try {
    names = fs.readdirSync(path.join(home, 'profiles'));
  } catch {
    return [];
  }
  const packs = [];
  for (const name of names) {
    const dir = path.join(home, 'profiles', name, 'node_modules', 'dsh-bizsim-pack');
    if (!fs.existsSync(path.join(dir, 'scripts/bsim/cli.mjs'))) continue;
    let version = null;
    try {
      version = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version ?? null;
    } catch {
      version = null;
    }
    packs.push({ name, dir, version });
  }
  return packs;
}

const explicit = process.env.BSIM_PACK;
if (explicit) {
  const cli = path.join(explicit, 'scripts/bsim/cli.mjs');
  if (!fs.existsSync(cli)) fail(`BSIM_PACK points at ${explicit}, but scripts/bsim/cli.mjs is missing`);
  viaNode('BSIM_PACK', cli);
}

const COMPAT_FALLBACK_VERBS = new Set(['accept-pack', 'migrate-case', 'status']);
const subcommand = args[0] === '--which'
  ? (args[1] ?? '')
  : (args.find((arg) => !arg.startsWith('-')) ?? '');
const preferredPack = (list) => {
  const sorted = [...list].sort((a, b) => (a.name === 'bizsim' ? -1 : b.name === 'bizsim' ? 1 : a.name.localeCompare(b.name)));
  return sorted[0];
};

const recorded = recordedVersions();
const packs = installedPacks();
if (recorded.length > 0) {
  let matched = null;
  let matchedVersion = null;
  for (const version of recorded) {
    const exact = packs.find((pack) => pack.version === version);
    if (exact) {
      matched = exact;
      matchedVersion = version;
      break;
    }
  }
  if (matched) {
    viaNode('INSTALLED_PACK', path.join(matched.dir, 'scripts/bsim/cli.mjs'), ` recorded=dsh-bizsim-pack@${matchedVersion}`);
  } else if (packs.length > 0 && COMPAT_FALLBACK_VERBS.has(subcommand)) {
    const preferred = preferredPack(packs);
    viaNode(
      'INSTALLED_PACK_COMPAT',
      path.join(preferred.dir, 'scripts/bsim/cli.mjs'),
      ` recorded=dsh-bizsim-pack@${recorded[0]} fallback=${preferred.name}@${preferred.version ?? 'unknown'}`,
    );
  } else if (packs.length > 0) {
    const found = packs.map((pack) => `${pack.name}@${pack.version ?? 'unknown'}`).join(', ');
    const expected = recorded.map((version) => `dsh-bizsim-pack@${version}`).join(' or ');
    fail(`case records ${expected}, but DSH_HOME has ${found}; install the recorded pack or set BSIM_PACK`);
  }
} else if (packs.length > 0) {
  // A legacy/imported case records no version: `bizsim` first, then by name.
  const preferred = preferredPack(packs);
  viaNode('INSTALLED_PACK', path.join(preferred.dir, 'scripts/bsim/cli.mjs'));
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

fail('no pack found; set BSIM_PACK, install the pack into a profile under DSH_HOME, or put bsim on PATH');
