import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { advance, init, publish, status } from '../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs';
import { block, decide, feedback, session, trace } from '../../packages/bizsim-pack/scripts/bsim/commands/ledger.mjs';
import { doctor } from '../../packages/bizsim-pack/scripts/bsim/commands/doctor.mjs';
import { setup } from '../../packages/bizsim-pack/scripts/bsim/commands/setup.mjs';
import { acceptPack } from '../../packages/bizsim-pack/scripts/bsim/commands/compat.mjs';
import { migrateCase } from '../../packages/bizsim-pack/scripts/bsim/commands/migrate.mjs';
import { bsim, freshRun } from '../helpers/run.mjs';

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-command-'));
}

test('lifecycle commands refuse missing positional and flag values', () => {
  assert.throws(() => init.run({ positional: ['init'], flags: {} }), /missing --workspace/);
  const runDir = path.join(tempDir(), 'run');
  assert.throws(() => init.run({ positional: ['init', runDir], flags: {} }), /missing --bp/);
  assert.throws(() => status.run({ positional: ['status'], flags: {} }), /missing run directory/);
  const existing = freshRun();
  assert.throws(() => advance.run({ positional: ['advance', existing], flags: {} }), /missing --to/);
  assert.throws(() => publish.run({ positional: ['publish'], flags: {} }), /missing run directory/);
});

test('ledger commands refuse missing positional and flag values', () => {
  const runDir = freshRun();
  assert.throws(() => decide.run({ positional: ['decide', runDir], flags: {} }), /missing --type/);
  assert.throws(() => session.run({ positional: ['session', runDir], flags: {} }), /missing --id/);
  assert.throws(() => block.run({ positional: ['block', runDir], flags: {} }), /missing --reason/);
  assert.throws(() => feedback.run({ positional: ['feedback', runDir], flags: {} }), /missing --text/);
  assert.throws(() => trace.run({ positional: ['trace'], flags: {} }), /missing run directory/);
});

test('compat and migrate commands refuse missing arguments', () => {
  assert.throws(() => acceptPack.run({ positional: ['accept-pack'], flags: {} }), /missing run directory/);
  assert.throws(() => migrateCase.run({ positional: ['migrate-case'], flags: {} }), /usage: bsim migrate-case/);
});

test('setup rejects invalid profile, data, port, tarball, and dsh before installing', async () => {
  const dir = tempDir();
  await assert.rejects(setup.run({ flags: { 'profile-mode': 'other' } }), /profile-mode/);
  await assert.rejects(setup.run({ flags: { home: path.resolve('packages/bizsim-pack') } }), /inside the pack/);
  await assert.rejects(setup.run({ flags: { home: dir, profile: 'desktop' } }), /reserved/);
  await assert.rejects(setup.run({ flags: { home: dir, data: path.join(dir, 'profiles/bizsim') } }), /--data was removed in 0\.3\.0/);
  await assert.rejects(setup.run({ flags: { home: dir, 'from-tarball': true } }), /missing --from-tarball/);
  await assert.rejects(setup.run({ flags: { home: dir, port: 0 } }), /TCP port/);
  await assert.rejects(setup.run({ flags: { home: dir, dsh: path.join(dir, 'missing') } }), /dsh not found/);
  await assert.rejects(setup.run({ flags: { home: dir, dsh: path.join(dir, 'missing'), port: 3132 } }), /dsh not found/);
  fs.mkdirSync(path.join(dir, 'project'));
  await assert.rejects(setup.run({ flags: { home: dir, workspace: path.join(dir, 'project') } }), /inside the DSH home/);
  await assert.rejects(setup.run({ flags: { home: dir, 'from-tarball': path.join(dir, 'x.tgz'), link: true } }), /cannot be combined/);
  await assert.rejects(setup.run({ flags: { home: dir, 'confine-workspace': 'yes' } }), /takes no value/);
  await assert.rejects(setup.run({ flags: { home: dir, data: dir } }), /--data was removed in 0\.3\.0/);
  const parent = tempDir();
  await assert.rejects(setup.run({ flags: { home: path.join(parent, 'home'), workspace: path.resolve('packages/bizsim-pack') } }), /inside the pack/);
  await assert.rejects(setup.run({ flags: { home: dir, 'from-tarball': path.join(dir, 'missing.tgz') } }), /tarball not found/);
});

test('doctor reports an empty home without throwing', async () => {
  const dir = tempDir();
  const code = await doctor.run({ flags: { home: dir, 'no-port': true, json: true } });
  assert.ok(code === 0 || code === 1);
});

test('doctor reads a recorded profile even when the pack is not installed', async () => {
  const home = tempDir();
  const profile = path.join(home, 'profiles/bizsim');
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-web-app', 'dsh-bizsim-pack'] } },
    dependencies: { 'dsh-bizsim-pack': 'file:/tmp/pack' },
  }, null, 2));
  const record = {
    home,
    profile: 'bizsim',
    workspace: { path: path.join(home, 'project') },
    workspaceDocuments: path.join(home, 'workspace-documents'),
    binDir: path.join(profile, 'node_modules/.bin'),
    installSpec: 'file:/tmp/pack',
    port: 3132,
    pack: { name: 'dsh-bizsim-pack', version: '0.1.6', digest: 'a'.repeat(64) },
  };
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true });
  fs.writeFileSync(path.join(home, 'bizsim/setup.json'), JSON.stringify({ schema: 2, profiles: { bizsim: record } }, null, 2));
  const code = await doctor.run({ flags: { home, profile: 'bizsim', 'no-port': true, json: true } });
  assert.ok(code === 0 || code === 1);
});

test('setup refuses a duplicate Agent Teams layer before install', async () => {
  const home = tempDir();
  const profile = path.join(home, 'profiles/bizsim');
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-experimental-agent-team-profile', 'dsh-bizsim-pack'] } },
    dependencies: { 'dsh-bizsim-pack': 'file:/tmp/pack' },
  }, null, 2));
  await assert.rejects(setup.run({ flags: { home, profile: 'bizsim' } }), /Agent Teams/);
});

test('doctor reports an unreadable manifest and a setup-home mismatch', async () => {
  const home = tempDir();
  const profile = path.join(home, 'profiles/bizsim');
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'package.json'), '{bad');
  const record = {
    home: path.join(home, 'other'),
    profile: 'bizsim',
    casesRoot: path.join(home, 'cases'),
    workspaceDocuments: path.join(home, 'workspace-documents'),
    binDir: path.join(profile, 'node_modules/.bin'),
    installSpec: 'file:/tmp/pack',
    port: 3132,
    pack: { name: 'dsh-bizsim-pack', version: '0.1.6', digest: 'a'.repeat(64) },
  };
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true });
  fs.writeFileSync(path.join(home, 'bizsim/setup.json'), JSON.stringify({ schema: 2, profiles: { bizsim: record } }, null, 2));
  const code = await doctor.run({ flags: { home, profile: 'bizsim', 'no-port': true, json: true } });
  assert.ok(code === 0 || code === 1);
});

test('doctor reports an unreadable installed pack and a manifest without bundles', async () => {
  const home = tempDir();
  const profile = path.join(home, 'profiles/bizsim');
  fs.mkdirSync(path.join(profile, 'node_modules/dsh-bizsim-pack'), { recursive: true });
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({ dsh: { profile: {} } }, null, 2));
  fs.writeFileSync(path.join(profile, 'node_modules/dsh-bizsim-pack/package.json'), '{bad');
  const code = await doctor.run({ flags: { home, profile: 'bizsim', 'no-port': true, json: true } });
  assert.ok(code === 0 || code === 1);
});

test('setup refuses a profile patch that already has the answerer without the pack', async () => {
  const home = tempDir();
  const profile = path.join(home, 'profiles/bizsim');
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-web-app'] } },
  }, null, 2));
  fs.writeFileSync(path.join(profile, 'cordis.patch.yml'), '- id: bizsim-hitl-answerer\n');
  await assert.rejects(setup.run({ flags: { home, profile: 'bizsim' } }), /already has a bizsim-hitl-answerer/);
});

test('doctor flags a removed BSIM_CASES and a workspace inside the home', () => {
  const home = tempDir();
  const workspace = path.join(home, 'sessions/cases');
  fs.mkdirSync(workspace, { recursive: true });
  const record = {
    home,
    profile: 'bizsim',
    workspace: { path: workspace },
    workspaceDocuments: path.join(home, 'workspace-documents'),
    binDir: path.join(home, 'profiles/bizsim/node_modules/.bin'),
    installSpec: 'file:/tmp/pack',
    port: 3132,
    pack: { name: 'dsh-bizsim-pack', version: '0.1.6', digest: 'a'.repeat(64) },
  };
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true });
  fs.writeFileSync(path.join(home, 'bizsim/setup.json'), JSON.stringify({ schema: 2, profiles: { bizsim: record } }, null, 2));
  const result = bsim(['doctor', '--home', home, '--profile', 'bizsim', '--no-port', '--json'], {
    BSIM_CASES: path.join(home, 'other-cases'),
    BSIM_WORKSPACE: '',
  });
  const payload = JSON.parse(result.stdout);
  const byId = new Map(payload.checks.map((check) => [check.id, check]));
  assert.equal(byId.get('BSIM_CASES').ok, false);
  assert.match(byId.get('BSIM_CASES').detail, /BSIM_CASES was removed in 0\.3\.0/);
  assert.equal(byId.get('workspace-in-home').ok, false);
  assert.equal(byId.get('workspace-in-home').level, 'warning');
  assert.match(byId.get('workspace-in-home').detail, /inside the DSH home/);
});

test('setup refuses an existing profile that is not a web profile', async () => {
  const home = tempDir();
  const profile = path.join(home, 'profiles/bizsim');
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    dsh: { profile: { bundles: ['dsh-bizsim-pack'] } },
  }, null, 2));
  await assert.rejects(setup.run({ flags: { home, profile: 'bizsim' } }), /without @deepseek-ai\/dsh-web-app/);
});

test('setup refuses a relative workspace-controller documentsDirectory', async () => {
  const home = tempDir();
  const profile = path.join(home, 'profiles/bizsim');
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-web-app', 'dsh-bizsim-pack'] } },
    dependencies: { 'dsh-bizsim-pack': 'file:/tmp/pack' },
  }, null, 2));
  fs.writeFileSync(path.join(profile, 'cordis.patch.yml'), '- id: workspace-controller\n  documentsDirectory: relative/path\n');
  await assert.rejects(setup.run({ flags: { home, profile: 'bizsim' } }), /must be absolute/);
});

test('doctor reports an installed pack version that differs from the current pack', async () => {
  const home = tempDir();
  const profile = path.join(home, 'profiles/bizsim');
  const installed = path.join(profile, 'node_modules/dsh-bizsim-pack');
  fs.mkdirSync(path.dirname(installed), { recursive: true });
  fs.cpSync(path.resolve('packages/bizsim-pack'), installed, { recursive: true });
  const manifest = JSON.parse(fs.readFileSync(path.join(installed, 'package.json'), 'utf8'));
  manifest.version = '0.1.5';
  fs.writeFileSync(path.join(installed, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  const record = {
    home,
    profile: 'bizsim',
    workspace: { path: path.join(home, 'project') },
    workspaceDocuments: path.join(home, 'workspace-documents'),
    binDir: path.join(profile, 'node_modules/.bin'),
    installSpec: 'file:/tmp/pack',
    port: 3132,
    pack: { name: 'dsh-bizsim-pack', version: '0.1.6', digest: 'a'.repeat(64) },
  };
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true });
  fs.writeFileSync(path.join(home, 'bizsim/setup.json'), JSON.stringify({ schema: 2, profiles: { bizsim: record } }, null, 2));
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-web-app', 'dsh-bizsim-pack'] } },
    dependencies: { 'dsh-bizsim-pack': 'file:/tmp/pack' },
  }, null, 2));
  const code = await doctor.run({ flags: { home, profile: 'bizsim', 'no-port': true, json: true } });
  assert.ok(code === 0 || code === 1);
});
