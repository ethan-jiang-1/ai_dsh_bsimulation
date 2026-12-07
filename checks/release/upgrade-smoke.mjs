#!/usr/bin/env node
/**
 * Release-only upgrade smoke: install an older pack, create a case, install the
 * current pack over it, and prove the old case fails closed until `accept-pack`,
 * then continues; `migrate-case` forks it; a new case works. Without `--ref`
 * the "older" pack is the current tree with a 0.0.9 version (fast mechanic
 * check). With `--ref <git-ref>` it is the real historical pack from that
 * commit, so a 0.1.5 → current case is exercised.
 *
 * Usage: node checks/release/upgrade-smoke.mjs [--ref <git-ref>] [--keep]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeRunner } from './smoke-run.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pack = path.join(root, 'packages/bizsim-pack');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-upgrade-smoke-'));
const home = path.join(tmp, 'home');
const cases = path.join(tmp, 'cases');
const keep = process.argv.includes('--keep');
const refIndex = process.argv.indexOf('--ref');
const historicalRef = refIndex >= 0 ? process.argv[refIndex + 1] : null;
if (refIndex >= 0 && (!historicalRef || historicalRef.startsWith('--'))) {
  throw new Error('--ref needs a git ref');
}

const run = makeRunner(root);
const dshWrapper = process.env.DSH_BIN || (() => {
  const wrapper = path.join(tmp, 'dsh.mjs');
  const vendorCli = path.join(root, 'vendor/dsh/apps/cli/src/bin.ts');
  fs.writeFileSync(
    wrapper,
    `#!/usr/bin/env node\nimport { spawnSync } from 'node:child_process';\nconst result = spawnSync(process.execPath, ['--import', 'tsx/esm', ${JSON.stringify(vendorCli)}, ...process.argv.slice(2)], { stdio: 'inherit' });\nprocess.exit(result.status ?? 1);\n`,
    'utf8',
  );
  return wrapper;
})();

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
  let oldManifest;
  if (historicalRef) {
    const archive = path.join(tmp, 'old-source.tar');
    run('git', ['archive', '--format=tar', '--output', archive, historicalRef, 'packages/bizsim-pack']);
    fs.mkdirSync(oldPack, { recursive: true });
    run('tar', ['-xf', archive, '-C', tmp]);
    fs.cpSync(path.join(tmp, 'packages/bizsim-pack'), oldPack, { recursive: true });
    oldManifest = JSON.parse(fs.readFileSync(path.join(oldPack, 'package.json'), 'utf8'));
  } else {
    fs.cpSync(pack, oldPack, {
      recursive: true,
      filter: (source) => !/[\\/]node_modules([\\/]|$)/.test(source) && !source.endsWith('.tgz'),
    });
    setPackVersion(oldPack, '0.0.9');
    oldManifest = { name: 'dsh-bizsim-pack', version: '0.0.9', main: JSON.parse(fs.readFileSync(path.join(oldPack, 'package.json'), 'utf8')).main };
  }
  const currentManifest = JSON.parse(fs.readFileSync(path.join(pack, 'package.json'), 'utf8'));
  if (String(oldManifest.main ?? '').startsWith('./lib/') && !fs.existsSync(path.join(oldPack, 'lib/index.js'))) {
    run(process.execPath, [path.join(root, 'tools/build/pack.ts'), '--pack-dir', oldPack], {}, root);
  }
  if (String(currentManifest.main ?? '').startsWith('./lib/') && !fs.existsSync(path.join(pack, 'lib/index.js'))) {
    run(process.execPath, [path.join(root, 'tools/build/pack.ts'), '--pack-dir', pack], {}, root);
  }
  run('pnpm', ['pack', '--pack-destination', tmp], {}, oldPack);
  run('pnpm', ['pack', '--pack-destination', tmp], {}, pack);
  const oldTarball = path.join(tmp, `${oldManifest.name}-${oldManifest.version}.tgz`);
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
  // The mechanic mode copies the current pack and calls it 0.0.9; that CLI
  // already uses the workspace/slug contract. Historical 0.3+ packs do too;
  // only the 0.1/0.2 case-root releases take a bare case directory.
  const oldUsesWorkspace = oldManifest.version === '0.0.9'
    || !/^0\.[012]\./.test(oldManifest.version);
  const oldCase = oldUsesWorkspace ? path.join(cases, 'runs', 'case-old') : path.join(cases, 'case-old');
  if (oldUsesWorkspace) {
    run(process.execPath, [cli, 'init', '--workspace', cases, '--slug', 'old', '--bp', path.join(root, 'tests/fixtures/bp/sample.md'), '--type', 'quick_review']);
  } else {
    run(process.execPath, [cli, 'init', oldCase, '--bp', path.join(root, 'tests/fixtures/bp/sample.md'), '--type', 'quick_review']);
  }
  const oldDigest = JSON.parse(fs.readFileSync(path.join(oldCase, 'state.json'), 'utf8')).agent_pack.digest;

  dsh(['plugin', '--profile', 'bizsim', 'add', `file:${currentTarball}`], env);
  const installedVersion = JSON.parse(fs.readFileSync(path.join(installed, 'package.json'), 'utf8')).version;
  if (installedVersion !== currentManifest.version) {
    throw new Error(`upgrade installed ${installedVersion}, expected ${currentManifest.version}`);
  }
  // A pre-workspace release (0.1.x) puts the cases directly under `cases/`, which
  // the current product classifies as a run set and deliberately refuses as a
  // workspace. The user's migration is a project directory with the case adopted
  // under `runs/`, so doctor is pointed at that. Asserting PASS on the old run set
  // would be asserting that the refusal does not work.
  const project = path.join(tmp, 'project');
  fs.mkdirSync(project, { recursive: true });
  // Everything from here on needs a *project* workspace. A pre-workspace release
  // puts cases directly under `cases/`, so that directory is a run set now; the
  // current contract is a project directory with runs under `runs/`.
  const workspace = oldUsesWorkspace ? cases : project;
  const doctorWorkspace = workspace;
  const doctor = run(process.execPath, [
    cli, 'doctor', '--home', home, '--profile', 'bizsim', '--workspace', doctorWorkspace, '--no-port',
    '--dsh', dshWrapper,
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

  const accepted = result(process.execPath, [cli, 'accept-pack', oldCase]);
  if (accepted.status !== 0) throw new Error(`accept-pack failed: ${accepted.stderr}`);
  const packGate = result(process.execPath, [cli, 'check', oldCase, '--gate', 'pack']);
  if (packGate.status !== 0 || !/PASS pack/.test(packGate.stdout)) {
    throw new Error(`pack gate did not pass after accept-pack: ${packGate.stdout}${packGate.stderr}`);
  }
  const afterAccept = JSON.parse(fs.readFileSync(path.join(oldCase, 'state.json'), 'utf8'));
  if (afterAccept.agent_pack.digest !== oldDigest) throw new Error('accept-pack rewrote the recorded identity');
  if (!afterAccept.pack_accept || !/^[a-f0-9]{64}$/.test(afterAccept.pack_accept.digest)) {
    throw new Error('accept-pack did not record the accepted identity');
  }
  const advanceAfterAccept = result(process.execPath, [cli, 'advance', oldCase, '--to', 'framed']);
  if (/agent pack mismatch/.test(advanceAfterAccept.stderr)) {
    throw new Error('accept-pack did not unblock the old case');
  }

  const migrated = path.join(workspace, 'runs', 'case-migrated');
  run(process.execPath, [cli, 'migrate-case', oldCase, migrated]);
  const migratedState = JSON.parse(fs.readFileSync(path.join(migrated, 'state.json'), 'utf8'));
  if (migratedState.run_id !== 'case-migrated') throw new Error('migrated case has the wrong run_id');
  if (migratedState.session_id !== null) throw new Error('migrated case kept the old session');
  if (migratedState.migrated_from?.run_id !== 'case-old') throw new Error('migrated case lost provenance');
  const migratedStatus = result(process.execPath, [cli, 'status', migrated]);
  if (migratedStatus.status !== 0) throw new Error(`migrated case status failed: ${migratedStatus.stderr}`);
  if (/run manual does not match the pack/.test(migratedStatus.stderr)) {
    throw new Error(`migrated case emitted manual drift warning: ${migratedStatus.stderr}`);
  }

  const newCase = path.join(workspace, 'runs', 'case-new');
  run(process.execPath, [cli, 'init', '--workspace', workspace, '--slug', 'new', '--bp', path.join(root, 'tests/fixtures/bp/sample.md'), '--type', 'quick_review']);
  const newState = JSON.parse(fs.readFileSync(path.join(newCase, 'state.json'), 'utf8'));
  if (newState.agent_pack.version !== currentManifest.version) throw new Error('new case did not record the upgraded pack');
  const status = result(process.execPath, [cli, 'status', newCase]);
  if (status.status !== 0 || !status.stdout.includes('case-new')) throw new Error('new case is not readable');
  process.stdout.write(`upgrade smoke: PASS (${oldManifest.version} -> ${currentManifest.version}, accept-pack continued, migrate-case forked, new case ok)\n`);
} finally {
  if (!keep) fs.rmSync(tmp, { recursive: true, force: true });
  else process.stdout.write(`upgrade smoke: kept ${tmp}\n`);
}
