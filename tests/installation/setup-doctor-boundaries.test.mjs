import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeFakeDsh } from '../helpers/fake-dsh.mjs';
import { bsim, ROOT } from '../helpers/run.mjs';

const PACK = path.join(ROOT, 'packages/bizsim-pack');

function temp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-install-'));
  return { root, dsh: makeFakeDsh(root, PACK) };
}


function readRecord(home, profile = 'bizsim') {
  const file = path.join(home, 'bizsim/setup.json');
  const value = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (value.schema === 2) return value.profiles[profile];
  return value;
}

function writeRecord(home, record, profile = 'bizsim') {
  const file = path.join(home, 'bizsim/setup.json');
  const value = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (value.schema === 2) value.profiles[profile] = record;
  else Object.assign(value, record);
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function workspaceOf(root) {
  const workspace = path.join(root, 'project');
  fs.mkdirSync(workspace, { recursive: true });
  return workspace;
}

function runSetup(root, dsh, args = []) {
  return bsim(['setup', '--install', '--home', path.join(root, 'home'), '--workspace', workspaceOf(root), '--dsh', dsh, ...args]);
}

test('a dedicated setup writes one workspace row and the lead/zh defaults', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const result = runSetup(root, dsh, ['--json']);
  assert.equal(result.status, 0, result.stderr);
  const record = readRecord(home);
  assert.equal(record.profileMode, 'dedicated');
  assert.equal(record.workspaceConfined, true);
  const patch = fs.readFileSync(path.join(home, 'profiles/bizsim/cordis.patch.yml'), 'utf8');
  assert.equal((patch.match(/id: workspace-controller/g) ?? []).length, 1);
  assert.match(patch, /default: lead/);
  assert.match(patch, /preference: zh/);
  // The host's debugging ledger tab is off in the product's own profile.
  assert.match(patch, /- id: ui-trajectory\n  disabled: true/);
  const doctor = bsim(['doctor', '--home', home, '--profile', 'bizsim', '--workspace', workspaceOf(root), '--dsh', dsh, '--no-port']);
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr);
  assert.match(doctor.stdout, /PASS setup-home/);
  assert.match(doctor.stdout, /PASS setup-pack-digest/);
});

test('a shared profile keeps its locale/default and records no confinement', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const profile = path.join(home, 'profiles/shared');
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    name: 'dsh-profile-shared',
    private: true,
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } },
  }, null, 2));
  fs.writeFileSync(path.join(profile, 'cordis.patch.yml'), "- id: locale\n  name: '@deepseek-ai/dsh-client-locale'\n  config:\n    preference: en\n");
  const result = runSetup(root, dsh, ['--profile', 'shared', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const record = readRecord(home, 'shared');
  assert.equal(record.profileMode, 'shared');
  assert.equal(record.workspaceConfined, false);
  const patch = fs.readFileSync(path.join(profile, 'cordis.patch.yml'), 'utf8');
  assert.doesNotMatch(patch, /default: lead/);
  assert.doesNotMatch(patch, /preference: zh/);
  assert.doesNotMatch(patch, /id: workspace-controller/);
  assert.doesNotMatch(patch, /id: ui-trajectory/);
  const doctor = bsim(['doctor', '--home', home, '--profile', 'shared', '--workspace', workspaceOf(root), '--dsh', dsh, '--no-port']);
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr);
  assert.match(doctor.stdout, /WARN workspace-documents/);
});

test('an existing quoted workspace row is used once, never duplicated', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const docs = path.join(home, 'workspace-documents');
  const profile = path.join(home, 'profiles/probe');
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    name: 'dsh-profile-probe',
    private: true,
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } },
  }, null, 2));
  fs.writeFileSync(path.join(profile, 'cordis.patch.yml'), `- id: "workspace-controller"\n  name: "@deepseek-ai/dsh-api-workspace-controller"\n  config:\n    documentsDirectory: ${JSON.stringify(docs)}\n`);
  fs.mkdirSync(docs, { recursive: true });
  const result = runSetup(root, dsh, ['--profile', 'probe', '--profile-mode', 'dedicated', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const patch = fs.readFileSync(path.join(profile, 'cordis.patch.yml'), 'utf8');
  assert.equal((patch.match(/id: ("?)workspace-controller\1/g) ?? []).length, 1);
  assert.match(patch, /default: lead/);
});

test('unusable workspace rows fail instead of becoming false confinement', () => {
  for (const [name, patch, pattern] of [
    ['no-config', '- id: workspace-controller\n', /no documentsDirectory/],
    ['disabled', '- id: workspace-controller\n  disabled: true\n', /disabled/],
    ['flow', '[ { id: workspace-controller } ]\n', /flow-style root array/],
  ]) {
    const { root, dsh } = temp();
    const home = path.join(root, 'home');
    const profile = path.join(home, 'profiles/probe');
    fs.mkdirSync(profile, { recursive: true });
    fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
      name: `dsh-profile-${name}`,
      private: true,
      dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } },
    }, null, 2));
    fs.writeFileSync(path.join(profile, 'cordis.patch.yml'), patch);
    const result = runSetup(root, dsh, ['--profile', 'probe', '--profile-mode', 'dedicated']);
    assert.equal(result.status, 2, `${name}: ${result.stdout}`);
    assert.match(result.stderr, pattern);
    const after = fs.readFileSync(path.join(profile, 'cordis.patch.yml'), 'utf8');
    assert.equal((after.match(/id: ("?)workspace-controller\1/g) ?? []).length, 1, `${name} duplicated the row`);
  }
});

test('setup refuses a workspace inside the home before installing', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  const inside = path.join(home, 'profiles/bizsim/node_modules/project');
  fs.mkdirSync(inside, { recursive: true });
  const result = bsim([
    'setup', '--home', home,
    '--workspace', inside,
    '--dsh', dsh,
  ]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /inside the DSH home/);
  assert.equal(fs.existsSync(path.join(home, 'bizsim/setup.json')), false);
  assert.equal(fs.existsSync(path.join(home, 'profiles')), true);
});

test('doctor fails a copied home, a tampered pack, a file root, and port zero', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  assert.equal(runSetup(root, dsh).status, 0);

  const ws = workspaceOf(root);
  const copy = path.join(root, 'home-copy');
  fs.cpSync(home, copy, { recursive: true });
  const copied = bsim(['doctor', '--home', copy, '--profile', 'bizsim', '--workspace', ws, '--dsh', dsh, '--no-port']);
  assert.equal(copied.status, 1);
  assert.match(copied.stdout, /FAIL setup-home/);

  const installed = path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack/src/index.js');
  fs.appendFileSync(installed, '\n// tampered\n');
  const tampered = bsim(['doctor', '--home', home, '--profile', 'bizsim', '--workspace', ws, '--dsh', dsh, '--no-port']);
  assert.equal(tampered.status, 1);
  assert.match(tampered.stdout, /FAIL setup-pack-digest/);

  const fileWorkspace = path.join(root, 'workspace-file');
  fs.writeFileSync(fileWorkspace, 'not a directory\n');
  const record = readRecord(home);
  record.workspace = { path: fileWorkspace };
  writeRecord(home, record);
  const fileRoot = bsim(['doctor', '--home', home, '--profile', 'bizsim', '--dsh', dsh, '--no-port']);
  assert.equal(fileRoot.status, 1);
  assert.match(fileRoot.stdout, /FAIL workspace/);

  const zero = bsim(['doctor', '--home', home, '--profile', 'bizsim', '--dsh', dsh, '--port', '0']);
  assert.equal(zero.status, 1);
  assert.match(zero.stdout, /FAIL port: 0/);
  assert.doesNotMatch(zero.stderr, /RangeError/);
});

test('a blank home resolves to the global default and a workspace inside it is refused', () => {
  const { root, dsh } = temp();
  const blank = bsim(['setup', '--install', '--dsh', dsh, '--json'], { DSH_HOME: '', BSIM_HOME: '' });
  assert.equal(blank.status, 2);
  assert.match(blank.stderr, /global DSH home/);
  const insideWorkspace = path.join(root, 'home/profiles/bizsim/node_modules/project');
  fs.mkdirSync(insideWorkspace, { recursive: true });
  const inside = bsim([
    'setup', '--home', path.join(root, 'home'),
    '--workspace', insideWorkspace,
    '--dsh', dsh,
  ]);
  assert.equal(inside.status, 2);
  assert.match(inside.stderr, /inside the DSH home/);
});

test('a legacy setup-owned profile is re-detected as dedicated and restores defaults', () => {
  const { root, dsh } = temp();
  const home = path.join(root, 'home');
  assert.equal(runSetup(root, dsh).status, 0);
  const patchFile = path.join(home, 'profiles/bizsim/cordis.patch.yml');
  const setupFile = path.join(home, 'bizsim/setup.json');
  const record = readRecord(home);
  delete record.profileMode;
  delete record.workspaceConfined;
  writeRecord(home, record);
  fs.writeFileSync(patchFile, fs.readFileSync(patchFile, 'utf8')
    .replace(/\n- id: agent-preset-registry\n(?:  .*\n)*/m, '\n')
    .replace(/\n- id: locale\n(?:  .*\n)*/m, '\n'));
  const warning = bsim(['doctor', '--home', home, '--profile', 'bizsim', '--workspace', workspaceOf(root), '--dsh', dsh, '--no-port']);
  assert.equal(warning.status, 0, warning.stdout + warning.stderr);
  assert.match(warning.stdout, /WARN profile-defaults/);

  const again = runSetup(root, dsh, ['--json']);
  assert.equal(again.status, 0, again.stderr);
  const restored = readRecord(home);
  assert.equal(restored.profileMode, 'dedicated');
  const patch = fs.readFileSync(patchFile, 'utf8');
  assert.match(patch, /default: lead/);
  assert.match(patch, /preference: zh/);
});
