#!/usr/bin/env node
/**
 * Keyless clean-profile smoke: pack the current tree, install it into a
 * temporary DSH_HOME/web profile, and assert the BizSim rows compose.
 *
 * It never reads or writes the user's global DSH home. It boots the installed
 * profile once to prove real activation, then stops the server.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { packIdentity } from '../../packages/bizsim-pack/src/lib/pack-id.mjs';
import { fileURLToPath } from 'node:url';
import { makeRunner, resolveInstalledDshBin } from './smoke-run.mjs';
import { surfaceDiff, surfaceOf } from '../../tools/evidence/surface.mjs';
import { assertSingleWriter } from './single-writer.mjs';
import { bootPayloadProblems } from './boot-page.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// The gate proves the shipped composition, not the developer's local override:
// a dev shell may export DSH_PERMISSION_MODE=danger-full-access (see
// tools/dev/env.sh), so pin the child processes back to the product default.
process.env.DSH_PERMISSION_MODE = 'workspace-write';
const pack = path.join(root, 'packages/bizsim-pack');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-profile-smoke-'));
const home = path.join(tmp, 'home');
const keep = process.argv.includes('--keep');

function packHash() {
  const hash = crypto.createHash('sha256');
  const walk = (dir, rel = '') => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name === 'node_modules' || entry.name === '.DS_Store' || entry.name.endsWith('.tgz')) continue;
      const child = path.join(dir, entry.name);
      const childRel = path.posix.join(rel, entry.name);
      if (entry.isDirectory()) walk(child, childRel);
      else {
        hash.update(childRel, 'utf8');
        hash.update('\0');
        hash.update(fs.readFileSync(child));
        hash.update('\0');
      }
    }
  };
  walk(pack);
  return hash.digest('hex');
}

const run = makeRunner(root);
const vendorWeb = path.join(root, 'vendor/dsh/apps/web/dist/index.html');
const resolvedDshBin = process.env.DSH_BIN || (!fs.existsSync(vendorWeb) ? resolveInstalledDshBin(process.env, root) : null);

function dsh(args, env) {
  if (resolvedDshBin) return run(resolvedDshBin, args, env);
  return run(process.execPath, ['--import', 'tsx/esm', path.join(root, 'vendor/dsh/apps/cli/src/bin.ts'), ...args], env);
}

function assertRows(config, label) {
  const required = ['preset-lead', 'preset-analyst', 'preset-critic', 'preset-panelist', 'preset-validator', 'bizsim-hitl-answerer'];
  const missing = required.filter((row) => !config.includes(`id: ${row}`) && !config.includes(`id: '${row}'`));
  if (missing.length > 0) throw new Error(`${label} is missing: ${missing.join(', ')}`);
  // DSH 0.2.2 dsh-base ships dormant `agent-team`/`tool-agent-team` rows; verify the pack
  // carries no retired experimental AT bundle or removed `/list-agents` subpath, and keeps
  // `ui-agent-team`, `ui-brand-official`, and `skill-office` disabled by bundle base.
  const stale = [
    '@deepseek-ai/dsh-experimental-agent-team-profile',
    '@deepseek-ai/dsh-tool-subagent-control/list-agents',
    'tool-subagent-list-agents',
  ].filter((needle) => config.includes(needle));
  if (stale.length > 0) throw new Error(`${label} still contains: ${stale.join(', ')}`);
  for (const disabledId of ['ui-agent-team', 'ui-brand-official', 'skill-office']) {
    const rowMatch = new RegExp(`- id: '?${disabledId}'?(?:(?!\\n- id: )[\\s\\S])*?\\n  disabled: true\\b`).test(config);
    if (!rowMatch) throw new Error(`${label} did not disable ${disabledId}`);
  }
  return required.length;
}

/**
 * Resolve once something accepts TCP on the port. Reject if the child exits
 * first or the budget runs out, naming the child's output so a CI failure is
 * diagnosable.
 */
function waitForPort(port, child, output, timeoutMs = 45000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const attempt = () => {
      if (child.exitCode !== null) {
        reject(new Error(`profile exited (${child.exitCode}) before port ${port} opened: ${output().slice(-600)}`));
        return;
      }
      const socket = net.connect(port, '127.0.0.1');
      socket.once('connect', () => { socket.destroy(); resolve(); });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() - started > timeoutMs) {
          reject(new Error(`port ${port} did not open in ${timeoutMs}ms: ${output().slice(-600)}`));
        } else setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

/**
 * Fetch the boot page the launcher printed. The token URL redirects once and
 * sets a cookie; follow that manually so the assertion sees the real document
 * instead of the 303 that only proves the server is listening.
 */
async function bootPage(url, timeoutMs = 15000) {
  const signal = () => AbortSignal.timeout(timeoutMs);
  const first = await fetch(url, { redirect: 'manual', signal: signal() });
  if (first.status < 300 || first.status >= 400) {
    return { status: first.status, body: await first.text() };
  }
  const location = first.headers.get('location');
  const cookie = (first.headers.getSetCookie?.() ?? []).map((entry) => entry.split(';')[0]).join('; ');
  const second = await fetch(new URL(location, url), {
    headers: cookie ? { cookie } : {},
    signal: signal(),
  });
  return { status: second.status, body: await second.text() };
}

/**
 * Wait for the launcher's `dsh web: http://…/?token=…` line. The port opens a
 * moment before the line reaches the pipe, and the bare URL answers 404, so a
 * fallback without the token would turn a healthy boot into a false failure.
 */
async function waitForBootUrl(getOutput, port, timeoutMs = 10000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const match = /dsh web: (http:\/\/\S+)/.exec(getOutput());
    if (match) return match[1];
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return `http://127.0.0.1:${port}/`;
}

/**
 * Start the installed profile's web app, wait until the port accepts, assert no
 * activation error, assert the served document carries the pack's client entry,
 * then stop it. `--dump-config` proves composition; this proves the tree mounts
 * and the page the user sees is the one that ships.
 */
async function bootProfile(homeDir) {
  const port = 3200 + (process.pid % 200);
  const sourceCli = path.join(root, 'vendor/dsh/apps/cli/src/bin.ts');
  // A fresh git checkout has no vendored Web build; the supported fallback is an
  // installed DSH of the pinned version (via DSH_BIN or PATH auto-discovery),
  // matching tools/dev/gui.sh --dsh-bin.
  if (!resolvedDshBin && !fs.existsSync(vendorWeb)) {
    throw new Error(`no vendored Web build (${vendorWeb}) and no installed dsh in DSH_BIN or PATH; install dsh, set DSH_BIN, or run pnpm vendor:build`);
  }
  const args = ['--profile', 'bizsim', '--port', String(port), '--no-open'];
  const child = spawn(
    resolvedDshBin ?? process.execPath,
    resolvedDshBin ? args : ['--import', 'tsx/esm', sourceCli, ...args],
    {
      cwd: root,
      // The smoke is keyless and hermetic: credential inheritance and default
      // workspace bootstrap must not read or write the user's host home/Documents.
      env: {
        ...process.env,
        NODE_V8_COVERAGE: '',
        DSH_HOME: homeDir,
        BSIM_INHERIT_CREDENTIALS: '0',
        BSIM_AUTO_DEFAULT_WORKSPACE: '0',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  const exited = new Promise((resolve) => child.once('exit', (code, signal) => resolve({ code, signal })));
  try {
    await waitForPort(port, child, () => output);
    if (/activation (failed|error)|failed to load|cannot find module/i.test(output)) {
      throw new Error(`boot reported an activation error: ${output.slice(-600)}`);
    }
    // A composed row is not a mounted client half: the boot payload must name
    // the pack's client module, or the page installs without a BizSim surface.
    // The launcher prints its token URL on the next line after the port opens;
    // wait for that line instead of guessing a bare URL (which answers 404).
    const url = await waitForBootUrl(() => output, port);
    let page = await bootPage(url);
    for (let attempt = 0; attempt < 20 && page.status !== 200; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      page = await bootPage(url);
    }
    const problems = bootPayloadProblems(page);
    if (problems.length > 0) {
      throw new Error(`${problems.join('; ')} (${url})`);
    }
  } finally {
    child.kill('SIGTERM');
    await exited;
  }
}

function standaloneSmoke(tarball) {
  const standaloneHome = path.join(tmp, 'standalone-home');
  const standaloneWorkspace = path.join(tmp, 'standalone-project');
  fs.mkdirSync(standaloneWorkspace, { recursive: true });
  const wrapper = path.join(tmp, 'dsh.mjs');
  const cli = path.join(root, 'vendor/dsh/apps/cli/src/bin.ts');
  fs.writeFileSync(wrapper, `#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
const result = spawnSync(process.execPath, ['--import', 'tsx/esm', ${JSON.stringify(cli)}, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(result.status ?? 1);
`, 'utf8');
  const env = { DSH_HOME: standaloneHome };
  dsh(['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], env);
  dsh(['plugin', '--profile', 'bizsim', 'add', `file:${tarball}`], env);
  const profileDir = path.join(standaloneHome, 'profiles/bizsim');
  const patchFile = path.join(profileDir, 'cordis.patch.yml');
  const patchBefore = fs.readFileSync(patchFile, 'utf8');
  if (/id: workspace-controller|id: agent-preset-registry|id: locale|id: ui-trajectory/.test(patchBefore)) {
    throw new Error('the install wrote a product row into the profile patch');
  }
  const setup = JSON.parse(run(process.execPath, [
    path.join(pack, 'scripts/bsim/cli.mjs'), 'setup',
    '--home', standaloneHome,
    '--workspace', standaloneWorkspace,
    '--dsh', wrapper,
    '--json',
  ], {}, root));
  if (setup.workspaceDocuments !== undefined || setup.profileMode !== undefined) {
    throw new Error('setup recorded a removed profile field');
  }
  if (!String(setup.cli).endsWith(path.join('dsh-bizsim-pack', 'scripts/bsim/cli.mjs'))) {
    throw new Error(`setup recorded an unexpected CLI path: ${setup.cli}`);
  }
  if (fs.readFileSync(patchFile, 'utf8') !== patchBefore) throw new Error('setup edited the profile patch');
  const installedRoot = path.join(profileDir, 'node_modules/dsh-bizsim-pack');
  const installedIdentity = packIdentity(installedRoot);
  if (JSON.stringify(setup.pack) !== JSON.stringify(installedIdentity)) {
    throw new Error('setup.json pack identity does not match the installed package');
  }
  if (JSON.stringify(installedIdentity) !== JSON.stringify(packIdentity(pack))) {
    throw new Error('standalone install changed pack identity');
  }
  const installed = path.join(installedRoot, 'scripts/bsim/cli.mjs');
  run(process.execPath, [installed, 'doctor', '--home', standaloneHome, '--profile', 'bizsim', '--dsh', wrapper, '--no-port'], {}, root);
  const config = dsh(['--profile', 'bizsim', '--dump-config'], env);
  const rows = assertRows(config, 'standalone profile');
  // R-059 (platform/host-boundary): a profile with no locale/preset/work-details preference gets bundle defaults.
  if (!/preference:\s*'?zh'?\b/.test(config)) {
    throw new Error('standalone profile did not get the Chinese locale base');
  }
  if (!/default:\s*'?lead'?\b/.test(config)) {
    throw new Error('standalone profile did not get the lead preset base');
  }
  if (!/transcriptView:\s*'?compact'?\b/.test(config)) {
    throw new Error('standalone profile did not get the compact work-details base');
  }
  if (!/performanceUsage:\s*'?compact'?\b/.test(config)) {
    throw new Error('standalone profile did not get the compact performance-usage base');
  }
  if (!/id:\s*ui-settings[\s\S]{0,120}?enabled:\s*false\b/.test(config)) {
    throw new Error('standalone profile did not get the ui-settings enabled: false base');
  }

  run(process.execPath, [installed, 'init', '--workspace', standaloneWorkspace, '--slug', 'smoke', '--bp', path.join(root, 'tests/fixtures/bp/sample.md'), '--type', 'quick_review'], {}, root);
  const caseDir = path.join(standaloneWorkspace, 'runs', 'case-smoke');
  const patchBeforeUninstall = fs.readFileSync(patchFile, 'utf8');
  assertSingleWriter({
    cli: installed,
    workspace: path.join(tmp, 'single-writer-project'),
    bp: path.join(root, 'tests/fixtures/bp/sample.md'),
    cwd: root,
  });
  run(process.execPath, [installed, 'uninstall', '--home', standaloneHome, '--profile', 'bizsim', '--json'], {}, root);
  if (fs.readFileSync(patchFile, 'utf8') !== patchBeforeUninstall) throw new Error('uninstall edited the profile patch');
  if (fs.existsSync(path.join(standaloneHome, 'bizsim/setup.json'))) throw new Error('uninstall left the setup record');
  dsh(['plugin', '--profile', 'bizsim', 'remove', 'dsh-bizsim-pack'], env);
  const after = JSON.parse(fs.readFileSync(path.join(profileDir, 'package.json'), 'utf8'));
  if ((after?.dsh?.profile?.bundles ?? []).includes('dsh-bizsim-pack')) throw new Error('uninstall left the pack bundle selected');
  if (!fs.existsSync(path.join(caseDir, 'state.json'))) throw new Error('uninstall removed the case');
  const status = run(process.execPath, [path.join(pack, 'scripts/bsim/cli.mjs'), 'status', caseDir], { BSIM_PACK: pack }, root);
  if (!status.includes('case-smoke')) throw new Error('case is not readable after uninstall');
  process.stdout.write(`standalone smoke: PASS (${rows} rows, uninstall kept case, home=${standaloneHome})\n`);
}

function sharedSmoke(tarball) {
  const sharedHome = path.join(tmp, 'shared-home');
  const env = { DSH_HOME: sharedHome };
  dsh(['--profile', 'shared', '--from-default-profile', 'web', '--dump-config'], env);
  const profile = path.join(sharedHome, 'profiles/shared');
  fs.writeFileSync(path.join(profile, 'cordis.patch.yml'), [
    "- id: agent-preset-registry\n  name: '@deepseek-ai/dsh-agent-preset-registry'\n  config:\n    default: standard\n",
    "- id: locale\n  name: '@deepseek-ai/dsh-client-locale'\n  config:\n    preference: en\n",
    "- id: ui-chat\n  name: '@deepseek-ai/dsh-client-ui-chat'\n  config:\n    transcriptView: detailed\n",
    "- id: ui-settings\n  name: '@deepseek-ai/dsh-client-ui-settings'\n  config:\n    enabled: true\n",
  ].join(''));
  const rowBlock = (text, id) => {
    const lines = text.split('\n');
    const start = lines.findIndex((line) => line === `- id: ${id}`);
    if (start < 0) return '';
    const out = [];
    for (let i = start + 1; i < lines.length; i += 1) {
      if (/^- id:/.test(lines[i])) break;
      if (/^#/.test(lines[i])) continue;
      out.push(lines[i]);
    }
    return out.join('\n');
  };
  const before = dsh(['--profile', 'shared', '--dump-config'], env);
  dsh(['plugin', '--profile', 'shared', 'add', `file:${tarball}`], env);
  const config = dsh(['--profile', 'shared', '--dump-config'], env);
  assertRows(config, 'shared profile');
  if (!config.includes('preference: en')) throw new Error('shared profile lost its locale preference');
  if (rowBlock(config, 'agent-preset-registry') !== rowBlock(before, 'agent-preset-registry')) {
    throw new Error('shared install changed the default preset row');
  }
  if (rowBlock(config, 'locale') !== rowBlock(before, 'locale')) {
    throw new Error('shared install changed the locale row');
  }
  // R-059 (platform/host-boundary): a user's work-details choice (profile patch) survives the pack's compact base.
  if (rowBlock(config, 'ui-chat') !== rowBlock(before, 'ui-chat') || !rowBlock(config, 'ui-chat').includes('transcriptView: detailed')) {
    throw new Error('shared install overrode the user work-details choice');
  }
  if (rowBlock(config, 'ui-settings') !== rowBlock(before, 'ui-settings') || !rowBlock(config, 'ui-settings').includes('enabled: true')) {
    throw new Error('shared install overrode the user ui-settings enabled choice');
  }
  if (/disabled:\s*true/.test(rowBlock(config, 'tool-subagent'))
    !== /disabled:\s*true/.test(rowBlock(before, 'tool-subagent'))) {
    throw new Error('shared install changed a host subagent row');
  }
  if (config.split('\n').filter((line) => line === '- id: tool-present').length
    !== before.split('\n').filter((line) => line === '- id: tool-present').length) {
    throw new Error('shared install changed the host tool-present row');
  }
  process.stdout.write(`shared smoke: PASS (locale/default/host tools preserved, home=${sharedHome})\n`);
}

const requiredLib = [
  'lib/index.js',
  'lib/bsim-cli.js',
  'lib/client.js',
  'lib/types/src/index.d.ts',
].filter((rel) => !fs.existsSync(path.join(pack, rel)));
if (requiredLib.length > 0) {
  throw new Error(`missing pack build output (${requiredLib.join(', ')}); run pnpm build:pack before release:profile`);
}

const packBefore = packHash();
let failed = false;
try {
  run('pnpm', ['pack', '--pack-destination', tmp], {}, pack);
  const tarball = path.join(tmp, `dsh-bizsim-pack-${JSON.parse(fs.readFileSync(path.join(pack, 'package.json'), 'utf8')).version}.tgz`);
  if (!fs.existsSync(tarball)) throw new Error(`pack did not produce ${tarball}`);
  const env = { DSH_HOME: home };
  dsh(['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], env);
  dsh(['plugin', '--profile', 'bizsim', 'add', `file:${tarball}`], env);
  const installedRoot = path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack');
  const sourceIdentity = packIdentity(pack);
  const installedIdentity = packIdentity(installedRoot);
  if (JSON.stringify(sourceIdentity) !== JSON.stringify(installedIdentity)) {
    throw new Error(`tarball install changed pack identity: source ${sourceIdentity.digest}, installed ${installedIdentity.digest}`);
  }
  const config = dsh(['--profile', 'bizsim', '--dump-config'], env);
  const rows = assertRows(config, 'tarball profile');
  const hostVersion = dsh(['--version'], env).trim().replace(/^dsh\s+/, '');
  const surface = surfaceOf({ packRoot: installedRoot, configText: config, hostVersion });
  if (surface.sizes.presets.lead.patchBytes > 6200) {
    throw new Error(`lead preset patchBytes (${surface.sizes.presets.lead.patchBytes}) exceeds resident budget 6200`);
  }
  if (surface.sizes.totals.patchBytes > 16500) {
    throw new Error(`total preset patchBytes (${surface.sizes.totals.patchBytes}) exceeds resident budget 16500`);
  }
  if (surface.sizes.totals.skillCatalogBytes > 2200) {
    throw new Error(`total skillCatalogBytes (${surface.sizes.totals.skillCatalogBytes}) exceeds resident budget 2200`);
  }
  const surfaceFile = path.join(root, 'snapshots/surface/assembled.json');
  if (process.argv.includes('--record-surface')) {
    fs.mkdirSync(path.dirname(surfaceFile), { recursive: true });
    fs.writeFileSync(surfaceFile, `${JSON.stringify(surface, null, 2)}\n`);
    process.stdout.write(`surface: recorded ${path.relative(root, surfaceFile)} (${Object.keys(surface.presets).length} presets, ${surface.composition.ids.length} rows)\n`);
  } else {
    if (!fs.existsSync(surfaceFile)) throw new Error(`surface snapshot missing: ${path.relative(root, surfaceFile)}; run profile-smoke --record-surface`);
    const drift = surfaceDiff(JSON.parse(fs.readFileSync(surfaceFile, 'utf8')), surface);
    if (drift.length > 0) {
      throw new Error(`assembled surface drifted from the snapshot:\n${drift.map((line) => `  - ${line}`).join('\n')}`);
    }
  }
  await bootProfile(home);
  process.stdout.write(`profile smoke: PASS (${rows} rows, identity stable, home=${home})\n`);
  sharedSmoke(tarball);
  standaloneSmoke(tarball);
  if (packHash() !== packBefore) throw new Error('install/setup wrote into the pack directory');
} catch (error) {
  // A failing install/boot is the evidence; do not delete the temp home that
  // produced it. The path is printed so a later agent can inspect the profile.
  failed = true;
  process.stdout.write(`profile smoke: KEPT ${tmp} after failure\n`);
  throw error;
} finally {
  if (!keep && !failed) fs.rmSync(tmp, { recursive: true, force: true });
}
