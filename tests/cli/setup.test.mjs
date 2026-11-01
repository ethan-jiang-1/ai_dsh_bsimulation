import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { bsim, ROOT } from '../helpers/run.mjs';
import { inside, resolveHome } from '../../packages/bizsim-pack/scripts/bsim/env.mjs';

const PACK = path.join(ROOT, 'packages/bizsim-pack');
const LINK_TYPE = process.platform === 'win32' ? 'junction' : 'dir';

function setupFile(home) {
  return path.join(home, 'bizsim/setup.json');
}

function readRecord(home, profile = 'bizsim') {
  const value = JSON.parse(fs.readFileSync(setupFile(home), 'utf8'));
  if (value.schema === 2) return value.profiles[profile];
  return value;
}

function writeRecord(home, record, profile = 'bizsim') {
  const file = setupFile(home);
  const value = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (value.schema === 2) value.profiles[profile] = record;
  else Object.assign(value, record);
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function fakeDsh(root) {
  const file = path.join(root, 'dsh.mjs');
  const version = JSON.parse(fs.readFileSync(path.join(PACK, 'package.json'), 'utf8')).version;
  fs.writeFileSync(file, `#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
const args = process.argv.slice(2);
const home = process.env.DSH_HOME;
if (args.includes('--version')) { process.stdout.write('0.2.1-rc.2\\n'); process.exit(0); }
const p = args.indexOf('--profile');
const profile = p >= 0 ? args[p + 1] : 'bizsim';
const dir = path.join(home, 'profiles', profile);
const manifestFile = path.join(dir, 'package.json');
const read = () => JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
const write = (value) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(manifestFile, JSON.stringify(value, null, 2)); };
if (args.includes('--from-default-profile')) {
  write({ name: 'dsh-profile-' + profile, private: true, dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } } });
  process.exit(0);
}
if (args[0] === 'plugin') {
  const spec = args[args.indexOf('add') + 1];
  const manifest = read();
  manifest.dependencies = { ...(manifest.dependencies ?? {}), 'dsh-bizsim-pack': spec };
  manifest.dsh.profile.bundles.push('dsh-bizsim-pack');
  write(manifest);
  const installed = path.join(dir, 'node_modules', 'dsh-bizsim-pack');
  fs.mkdirSync(installed, { recursive: true });
  fs.writeFileSync(path.join(installed, 'package.json'), JSON.stringify({ name: 'dsh-bizsim-pack', version: ${JSON.stringify(version)} }));
  const bin = path.join(dir, 'node_modules', '.bin');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'bsim'), '#!/bin/sh\\nexit 0\\n');
  fs.chmodSync(path.join(bin, 'bsim'), 0o755);
  process.exit(0);
}
process.exit(0);
`, 'utf8');
  fs.chmodSync(file, 0o755);
  return file;
}

function temp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-setup-'));
  return { root, dsh: fakeDsh(root) };
}

test('setup creates an isolated home, web profile, workspace record, and setup.json', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const workspace = path.join(root, 'project');
  fs.mkdirSync(workspace);
  const result = bsim(['setup', '--install', '--home', home, '--workspace', workspace, '--dsh', dsh, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const setup = readRecord(home);
  assert.equal(setup.profile, 'bizsim');
  assert.equal(setup.workspace.path, fs.realpathSync(workspace));
  assert.equal(setup.casesRoot, undefined, 'setup records no case root');
  assert.equal(setup.workspaceDocuments, path.join(home, 'workspace-documents'));
  assert.match(setup.pack.digest, /^[a-f0-9]{64}$/);
  const manifest = JSON.parse(fs.readFileSync(path.join(home, 'profiles/bizsim/package.json'), 'utf8'));
  assert.ok(manifest.dsh.profile.bundles.includes('dsh-bizsim-pack'));
  const patch = fs.readFileSync(path.join(home, 'profiles/bizsim/cordis.patch.yml'), 'utf8');
  assert.match(patch, /id: workspace-controller/);
  assert.match(patch, /id: agent-preset-registry/);
  assert.match(patch, /default: lead/);
  assert.match(patch, /id: locale/);
  assert.match(patch, /preference: zh/);
  assert.match(patch, /documentsDirectory: "[^"]*workspace-documents"/);
  assert.equal(fs.existsSync(path.join(home, 'workspace-documents')), true);
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(home).mode & 0o777, 0o700);
    assert.equal(fs.statSync(path.join(home, 'bizsim/setup.json')).mode & 0o777, 0o600);
    assert.equal(fs.statSync(path.join(home, 'workspace-documents')).mode & 0o777, 0o700);
  }
});

test('setup confines the first-use workspace to the standalone home', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const workspace = path.join(root, 'project');
  fs.mkdirSync(workspace);
  const result = bsim(['setup', '--install', '--home', home, '--workspace', workspace, '--dsh', dsh, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const patch = fs.readFileSync(path.join(home, 'profiles/bizsim/cordis.patch.yml'), 'utf8');
  assert.match(patch, /documentsDirectory: "[^"]*workspace-documents"/);
  assert.equal(fs.existsSync(path.join(home, 'workspace-documents')), true);
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(path.join(home, 'workspace-documents')).mode & 0o777, 0o700);
  }
});

test('setup refuses the global home and a data root inside the pack', () => {
  const { root, dsh } = temp();
  const global = bsim(['setup', '--install', '--home', path.join(os.homedir(), '.dsh'), '--dsh', dsh]);
  assert.equal(global.status, 2);
  assert.match(global.stderr, /global DSH home/);
  const inside = bsim(['setup', '--install', '--home', path.join(root, 'home'), '--workspace', PACK, '--dsh', dsh]);
  assert.equal(inside.status, 2);
  assert.match(inside.stderr, /inside the pack/);
  const link = path.join(root, 'pack-link');
  fs.symlinkSync(PACK, link, LINK_TYPE);
  const viaLink = bsim(['setup', '--install', '--home', path.join(link, 'inside'), '--dsh', dsh]);
  assert.equal(viaLink.status, 2);
  assert.match(viaLink.stderr, /inside the pack/);
});

test('setup path guards canonicalize symlinks and reject a missing --home value', () => {
  assert.throws(() => resolveHome({ home: true }), /missing --home <dir>/);
  assert.throws(() => resolveHome({ home: '   ' }), /missing --home <dir>/);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-inside-'));
  const link = path.join(root, 'pack-link');
  fs.symlinkSync(PACK, link, LINK_TYPE);
  assert.equal(inside(PACK, path.join(link, 'cases')), true);
  assert.equal(inside(PACK, path.join(PACK, 'cases')), true);
  assert.equal(inside(PACK, path.join(root, 'cases')), false);
});

test('doctor passes a clean setup and fails a conflict or a missing pack', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const workspace = path.join(root, 'project');
  fs.mkdirSync(workspace);
  assert.equal(bsim(['setup', '--install', '--home', home, '--workspace', workspace, '--dsh', dsh]).status, 0);
  const clean = bsim(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port']);
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.match(clean.stdout, /doctor: PASS/);
  assert.match(clean.stdout, /PASS setup-pack/);
  assert.match(clean.stdout, /PASS workspace-documents/);

  const manifestFile = path.join(home, 'profiles/bizsim/package.json');
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  manifest.dsh.profile.bundles.push('@deepseek-ai/dsh-experimental-agent-team-profile');
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
  const conflict = bsim(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port']);
  assert.equal(conflict.status, 1);
  assert.match(conflict.stdout, /one-of-two/);

  manifest.dsh.profile.bundles = manifest.dsh.profile.bundles.filter((name) => name !== '@deepseek-ai/dsh-experimental-agent-team-profile');
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
  fs.rmSync(path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack'), { recursive: true });
  const missing = bsim(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port']);
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /pack-installed/);
});


test('doctor warns when setup.json records a different pack version', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const workspace = path.join(root, 'project');
  fs.mkdirSync(workspace);
  assert.equal(bsim(['setup', '--install', '--home', home, '--workspace', workspace, '--dsh', dsh]).status, 0);
  const setup = readRecord(home);
  setup.pack.version = '0.0.1';
  writeRecord(home, setup);
  const result = bsim(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /WARN setup-pack/);
  assert.match(result.stdout, /doctor: PASS/);
});

test('setup supports a custom profile and the --link spec', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const workspace = path.join(root, 'project');
  fs.mkdirSync(workspace);
  const result = bsim(['setup', '--install', '--profile', 'acme', '--home', home, '--workspace', workspace, '--link', '--dsh', dsh, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const acme = readRecord(home, 'acme');
  assert.equal(acme.profile, 'acme');
  assert.match(acme.installSpec, /^link:/);
  assert.equal(fs.existsSync(path.join(home, 'profiles/acme/node_modules/dsh-bizsim-pack/package.json')), true);
  const doctor = bsim(['doctor', '--home', home, '--profile', 'acme', '--dsh', dsh, '--no-port']);
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr);
  assert.match(doctor.stdout, /doctor: PASS/);
});


test('setup records no case root and refuses a missing dsh', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const result = bsim(['setup', '--install', '--home', home, '--dsh', dsh, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const setup = readRecord(home);
  assert.equal(setup.casesRoot, undefined);
  assert.equal(fs.existsSync(path.join(root, 'BizSim', 'cases')), false);
  assert.equal(fs.existsSync(path.join(PACK, 'cases')), false);
  const missing = bsim(['setup', '--install', '--home', path.join(root, 'other'), '--dsh', path.join(root, 'nope')]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /dsh not found/);
});


test('dedicated setup refuses an outside workspace row; shared setup records it without duplicating', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  assert.equal(bsim(['setup', '--install', '--home', home, '--dsh', dsh]).status, 0);
  const patchFile = path.join(home, 'profiles/bizsim/cordis.patch.yml');
  const custom = path.join(root, 'custom-documents');
  fs.mkdirSync(custom, { recursive: true });
  const original = fs.readFileSync(patchFile, 'utf8');
  fs.writeFileSync(patchFile, original.replace(/documentsDirectory: .*/, `documentsDirectory: ${JSON.stringify(custom)}`));

  const dedicated = bsim(['setup', '--install', '--home', home, '--dsh', dsh, '--json']);
  assert.equal(dedicated.status, 2);
  assert.match(dedicated.stderr, /dedicated mode/);
  assert.equal((fs.readFileSync(patchFile, 'utf8').match(/id: workspace-controller/g) ?? []).length, 1);

  const shared = bsim(['setup', '--install', '--home', home, '--dsh', dsh, '--profile-mode', 'shared', '--json']);
  assert.equal(shared.status, 0, shared.stderr);
  const setup = readRecord(home);
  assert.equal(setup.workspaceDocuments, custom);
  assert.equal(setup.profileMode, 'shared');
  assert.equal(setup.workspaceConfined, false);
  assert.equal((fs.readFileSync(patchFile, 'utf8').match(/id: workspace-controller/g) ?? []).length, 1);
});


test('doctor fails when the configured port is in use', async () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const workspace = path.join(root, 'project');
  fs.mkdirSync(workspace);
  assert.equal(bsim(['setup', '--install', '--home', home, '--workspace', workspace, '--dsh', dsh, '--json']).status, 0);
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  try {
    const result = bsim(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--profile', 'bizsim', '--port', String(port)]);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /FAIL port/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});


test('doctor warns, not fails, when a manual profile has no recorded workspace documents', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const workspace = path.join(root, 'project');
  fs.mkdirSync(workspace);
  assert.equal(bsim(['setup', '--install', '--home', home, '--workspace', workspace, '--dsh', dsh]).status, 0);
  fs.rmSync(path.join(home, 'bizsim/setup.json'));
  fs.rmSync(path.join(home, 'workspace-documents'), { recursive: true, force: true });
  const result = bsim(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /WARN workspace-documents/);
  assert.match(result.stdout, /doctor: PASS/);
});


test('setup --from-tarball installs the artifact and records the installed identity', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const tarball = path.join(root, 'dsh-bizsim-pack-0.1.0.tgz');
  fs.writeFileSync(tarball, 'fake tarball');
  const result = bsim(['setup', '--install', '--home', home, '--from-tarball', tarball, '--dsh', dsh, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const tgz = readRecord(home);
  assert.equal(tgz.installSpec, `file:${tarball}`);
  assert.equal(tgz.pack.name, 'dsh-bizsim-pack');
  assert.match(tgz.pack.digest, /^[a-f0-9]{64}$/);
});

test('setup --from-tarball refuses a missing file and --link', () => {
  const { root, dsh } = temp();
  const missing = bsim(['setup', '--install', '--home', path.join(root, 'h1'), '--from-tarball', path.join(root, 'nope.tgz'), '--dsh', dsh]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /tarball not found/);
  const tarball = path.join(root, 'pack.tgz');
  fs.writeFileSync(tarball, 'fake');
  const conflict = bsim(['setup', '--install', '--home', path.join(root, 'h2'), '--from-tarball', tarball, '--link', '--dsh', dsh]);
  assert.equal(conflict.status, 2);
  assert.match(conflict.stderr, /cannot be combined/);
});

test('doctor rejects corrupt or incomplete setup.json with a named error', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  assert.equal(bsim(['setup', '--install', '--home', home, '--dsh', dsh]).status, 0);
  const file = path.join(home, 'bizsim/setup.json');
  const valid = JSON.parse(fs.readFileSync(file, 'utf8'));

  fs.writeFileSync(file, '{ not json\n');
  const corrupt = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port']);
  assert.equal(corrupt.status, 2);
  assert.match(corrupt.stderr, /invalid setup\.json/);

  const missing = { ...valid, profiles: { ...valid.profiles } };
  missing.profiles.bizsim = { ...missing.profiles.bizsim };
  delete missing.profiles.bizsim.workspaceDocuments;
  fs.writeFileSync(file, `${JSON.stringify(missing)}\n`);
  const incomplete = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port']);
  assert.equal(incomplete.status, 2);
  assert.match(incomplete.stderr, /workspaceDocuments/);

  const badPort = { ...valid, profiles: { ...valid.profiles, bizsim: { ...valid.profiles.bizsim, port: 'abc' } } };
  fs.writeFileSync(file, `${JSON.stringify(badPort)}\n`);
  const port = bsim(['doctor', '--home', home, '--dsh', dsh]);
  assert.equal(port.status, 2);
  assert.match(port.stderr, /port/);

  fs.writeFileSync(file, '{}\n');
  const empty = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port']);
  assert.equal(empty.status, 2);
  assert.match(empty.stderr, /schema/);
});

test('setup rejects a home or workspace that is a file', () => {
  const { root, dsh } = temp();
  const homeFile = path.join(root, 'home-file');
  fs.writeFileSync(homeFile, 'not a directory\n');
  const home = bsim(['setup', '--install', '--home', homeFile, '--dsh', dsh]);
  assert.equal(home.status, 2);
  assert.match(home.stderr, /not a directory/);

  const dataFile = path.join(root, 'workspace-file');
  fs.writeFileSync(dataFile, 'not a directory\n');
  const data = bsim(['setup', '--install', '--home', path.join(root, 'home'), '--workspace', dataFile, '--dsh', dsh]);
  assert.equal(data.status, 2);
  assert.match(data.stderr, /not a directory/);
});

test('setup and doctor reject an invalid profile name before touching DSH', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const setup = bsim(['setup', '--install', '--profile', '../escape', '--home', home, '--dsh', dsh]);
  assert.equal(setup.status, 2);
  assert.match(setup.stderr, /invalid profile name/);
  const doctor = bsim(['doctor', '--profile', '../escape', '--home', home, '--dsh', dsh, '--no-port']);
  assert.equal(doctor.status, 2);
  assert.match(doctor.stderr, /invalid profile name/);
});

test('setup records a workspace and creates no data root', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-wssetup-'));
  test.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, 'home');
  const workspace = path.join(base, 'project');
  fs.mkdirSync(workspace);
  const dsh = fakeDsh(base);
  const result = bsim(['setup', '--install', '--home', home, '--workspace', workspace, '--dsh', dsh, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const record = readRecord(home);
  assert.equal(record.workspace.path, fs.realpathSync(workspace));
  assert.equal(record.casesRoot, undefined);
  assert.equal(fs.existsSync(path.join(base, 'BizSim', 'cases')), false);
});

test('setup --create makes a missing workspace and refuses without it', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-create-'));
  test.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const dsh = fakeDsh(base);
  const home = path.join(base, 'home');
  const missing = path.join(base, 'fresh');
  const refused = bsim(['setup', '--install', '--home', home, '--workspace', missing, '--dsh', dsh]);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /does not exist/);
  const created = bsim(['setup', '--install', '--home', home, '--workspace', missing, '--create', '--dsh', dsh, '--json']);
  assert.equal(created.status, 0, created.stderr);
  assert.equal(readRecord(home).workspace.path, fs.realpathSync(missing));
});

function webProfile(home, profile) {
  const dir = path.join(home, 'profiles', profile);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
    name: `dsh-profile-${profile}`,
    private: true,
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } },
  }, null, 2));
  const patch = path.join(dir, 'cordis.patch.yml');
  fs.writeFileSync(patch, '# Your patch layer for this dsh profile.\n[]\n');
  return { dir, patch };
}

test('setup treats a shipped web profile as shared and leaves its patch alone', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const { patch } = webProfile(home, 'web');
  const before = fs.readFileSync(patch, 'utf8');
  const result = bsim(['setup', '--install', '--home', home, '--profile', 'web', '--dsh', dsh, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const record = readRecord(home, 'web');
  assert.equal(record.profileMode, 'shared');
  assert.equal(record.workspaceConfined, false);
  assert.equal(fs.readFileSync(patch, 'utf8'), before);
});

test('a custom profile name is shared unless it asks to be dedicated', () => {
  const auto = temp();
  const autoHome = path.join(auto.root, 'home');
  const autoPatch = webProfile(autoHome, 'acme').patch;
  const autoBefore = fs.readFileSync(autoPatch, 'utf8');
  const autoRun = bsim(['setup', '--install', '--home', autoHome, '--profile', 'acme', '--dsh', auto.dsh, '--json']);
  assert.equal(autoRun.status, 0, autoRun.stderr);
  assert.equal(readRecord(autoHome, 'acme').profileMode, 'shared');
  assert.equal(fs.readFileSync(autoPatch, 'utf8'), autoBefore);

  const forced = temp();
  const forcedHome = path.join(forced.root, 'home');
  const forcedRun = bsim(['setup', '--install', '--home', forcedHome, '--profile', 'acme', '--profile-mode', 'dedicated', '--dsh', forced.dsh, '--json']);
  assert.equal(forcedRun.status, 0, forcedRun.stderr);
  assert.equal(readRecord(forcedHome, 'acme').profileMode, 'dedicated');
});

test('an explicit shared mode overrides the product profile name', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const { patch } = webProfile(home, 'bizsim');
  const before = fs.readFileSync(patch, 'utf8');
  const result = bsim(['setup', '--install', '--home', home, '--profile', 'bizsim', '--profile-mode', 'shared', '--dsh', dsh, '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readRecord(home, 'bizsim').profileMode, 'shared');
  assert.equal(fs.readFileSync(patch, 'utf8'), before);
});

test('a recorded dedicated profile stays dedicated on a rerun', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const first = bsim(['setup', '--install', '--home', home, '--profile', 'probe', '--profile-mode', 'dedicated', '--dsh', dsh, '--json']);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(readRecord(home, 'probe').profileMode, 'dedicated');
  const second = bsim(['setup', '--install', '--home', home, '--profile', 'probe', '--dsh', dsh, '--json']);
  assert.equal(second.status, 0, second.stderr);
  assert.equal(readRecord(home, 'probe').profileMode, 'dedicated');
});
