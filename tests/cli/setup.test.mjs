import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { bsim, ROOT } from '../helpers/run.mjs';

const PACK = path.join(ROOT, 'packages/bizsim-pack');

function fakeDsh(root) {
  const file = path.join(root, 'dsh.mjs');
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
  fs.writeFileSync(path.join(installed, 'package.json'), JSON.stringify({ name: 'dsh-bizsim-pack', version: '0.1.0' }));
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

test('setup creates an isolated home, web profile, data root, and setup.json', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const data = path.join(root, 'cases');
  const result = bsim(['setup', '--home', home, '--data', data, '--dsh', dsh, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const setup = JSON.parse(fs.readFileSync(path.join(home, 'bizsim/setup.json'), 'utf8'));
  assert.equal(setup.profile, 'bizsim');
  assert.equal(setup.casesRoot, data);
  assert.equal(setup.workspaceDocuments, path.join(home, 'workspace-documents'));
  assert.match(setup.pack.digest, /^[a-f0-9]{64}$/);
  assert.equal(fs.existsSync(data), true);
  const manifest = JSON.parse(fs.readFileSync(path.join(home, 'profiles/bizsim/package.json'), 'utf8'));
  assert.ok(manifest.dsh.profile.bundles.includes('dsh-bizsim-pack'));
  const patch = fs.readFileSync(path.join(home, 'profiles/bizsim/cordis.patch.yml'), 'utf8');
  assert.match(patch, /id: workspace-controller/);
  assert.match(patch, /documentsDirectory: "[^"]*workspace-documents"/);
  assert.equal(fs.existsSync(path.join(home, 'workspace-documents')), true);
});

test('setup refuses the global home and a data root inside the pack', () => {
  const { root, dsh } = temp();
  const global = bsim(['setup', '--home', path.join(os.homedir(), '.dsh'), '--dsh', dsh]);
  assert.equal(global.status, 2);
  assert.match(global.stderr, /global DSH home/);
  const inside = bsim(['setup', '--home', path.join(root, 'home'), '--data', path.join(PACK, 'cases'), '--dsh', dsh]);
  assert.equal(inside.status, 2);
  assert.match(inside.stderr, /inside the pack/);
});

test('doctor passes a clean setup and fails a conflict or a missing pack', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  assert.equal(bsim(['setup', '--home', home, '--data', path.join(root, 'cases'), '--dsh', dsh]).status, 0);
  const clean = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port']);
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.match(clean.stdout, /doctor: PASS/);
  assert.match(clean.stdout, /PASS workspace-documents/);

  const manifestFile = path.join(home, 'profiles/bizsim/package.json');
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  manifest.dsh.profile.bundles.push('@deepseek-ai/dsh-experimental-agent-team-profile');
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
  const conflict = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port']);
  assert.equal(conflict.status, 1);
  assert.match(conflict.stdout, /one-of-two/);

  manifest.dsh.profile.bundles = manifest.dsh.profile.bundles.filter((name) => name !== '@deepseek-ai/dsh-experimental-agent-team-profile');
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
  fs.rmSync(path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack'), { recursive: true });
  const missing = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port']);
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /pack-installed/);
});


test('setup defaults the case root outside the pack and refuses a missing dsh', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const result = bsim(['setup', '--home', home, '--dsh', dsh, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const setup = JSON.parse(fs.readFileSync(path.join(home, 'bizsim/setup.json'), 'utf8'));
  assert.equal(setup.casesRoot, path.join(home, 'cases'));
  assert.equal(fs.existsSync(path.join(PACK, 'cases')), false);
  const missing = bsim(['setup', '--home', path.join(root, 'other'), '--dsh', path.join(root, 'nope')]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /dsh not found/);
});


test('setup does not override an existing workspace-controller row', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  assert.equal(bsim(['setup', '--home', home, '--dsh', dsh]).status, 0);
  const patchFile = path.join(home, 'profiles/bizsim/cordis.patch.yml');
  const custom = path.join(root, 'custom-documents');
  fs.mkdirSync(custom, { recursive: true });
  const original = fs.readFileSync(patchFile, 'utf8');
  fs.writeFileSync(patchFile, original.replace(/documentsDirectory: .*/, `documentsDirectory: ${JSON.stringify(custom)}`));
  const again = bsim(['setup', '--home', home, '--dsh', dsh, '--json']);
  assert.equal(again.status, 0, again.stderr);
  const setup = JSON.parse(fs.readFileSync(path.join(home, 'bizsim/setup.json'), 'utf8'));
  assert.equal(setup.workspaceDocuments, custom);
  const patch = fs.readFileSync(patchFile, 'utf8');
  assert.equal((patch.match(/id: workspace-controller/g) ?? []).length, 1);
});


test('doctor fails when the configured port is in use', async () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  assert.equal(bsim(['setup', '--home', home, '--dsh', dsh, '--json']).status, 0);
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  try {
    const result = bsim(['doctor', '--home', home, '--dsh', dsh, '--profile', 'bizsim', '--port', String(port)]);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /FAIL port/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});


test('doctor warns, not fails, when a manual profile has no recorded workspace documents', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  assert.equal(bsim(['setup', '--home', home, '--dsh', dsh]).status, 0);
  fs.rmSync(path.join(home, 'bizsim/setup.json'));
  fs.rmSync(path.join(home, 'workspace-documents'), { recursive: true, force: true });
  const result = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /WARN workspace-documents/);
  assert.match(result.stdout, /doctor: PASS/);
});


test('setup --from-tarball installs the artifact and records the installed identity', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const tarball = path.join(root, 'dsh-bizsim-pack-0.1.0.tgz');
  fs.writeFileSync(tarball, 'fake tarball');
  const result = bsim(['setup', '--home', home, '--from-tarball', tarball, '--dsh', dsh, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const setup = JSON.parse(fs.readFileSync(path.join(home, 'bizsim/setup.json'), 'utf8'));
  assert.equal(setup.installSpec, `file:${tarball}`);
  assert.equal(setup.pack.name, 'dsh-bizsim-pack');
  assert.match(setup.pack.digest, /^[a-f0-9]{64}$/);
});

test('setup --from-tarball refuses a missing file and --link', () => {
  const { root, dsh } = temp();
  const missing = bsim(['setup', '--home', path.join(root, 'h1'), '--from-tarball', path.join(root, 'nope.tgz'), '--dsh', dsh]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /tarball not found/);
  const tarball = path.join(root, 'pack.tgz');
  fs.writeFileSync(tarball, 'fake');
  const conflict = bsim(['setup', '--home', path.join(root, 'h2'), '--from-tarball', tarball, '--link', '--dsh', dsh]);
  assert.equal(conflict.status, 2);
  assert.match(conflict.stderr, /cannot be combined/);
});
