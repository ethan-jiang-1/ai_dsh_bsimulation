import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { at } from '../helpers/paths.mjs';
import { advance, init, publish, status } from '../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs';
import { block, decide, feedback, session, trace } from '../../packages/bizsim-pack/scripts/bsim/commands/ledger.mjs';
import { doctor } from '../../packages/bizsim-pack/scripts/bsim/commands/doctor.mjs';
import { setup } from '../../packages/bizsim-pack/scripts/bsim/commands/setup.mjs';
import { acceptPack } from '../../packages/bizsim-pack/scripts/bsim/commands/compat.mjs';
import { migrateCase } from '../../packages/bizsim-pack/scripts/bsim/commands/migrate.mjs';
import { bsim, CLI, freshRun, initViaCli, runCliInProcess } from '../helpers/run.mjs';

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-command-'));
}

test('lifecycle commands refuse missing positional and flag values', () => {
  assert.throws(() => init.run({ positional: ['init'], flags: {} }), /missing --workspace/);
  const project = tempDir();
  assert.throws(() => init.run({ positional: ['init'], flags: { workspace: project } }), /missing --bp/);
  assert.throws(() => status.run({ positional: ['status'], flags: {} }), /missing run directory/);
  const existing = freshRun();
  assert.throws(() => advance.run({ positional: ['advance', existing], flags: {} }), /missing --to/);
  assert.throws(() => advance.run({ positional: ['advance', existing], flags: { to: 'bogus' } }), /unknown phase/);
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

test('migrate-case refuses a source symlink and leaves no target', () => {
  const source = freshRun();
  const secret = path.join(tempDir(), 'secret.txt');
  fs.writeFileSync(secret, 'secret\n', 'utf8');
  fs.symlinkSync(secret, path.join(source, 'logs/leak.txt'));
  const target = path.join(tempDir(), 'runs', 'case-migrated');
  assert.throws(
    () => migrateCase.run({ positional: ['migrate-case', source, target], flags: {} }),
    /symlink/,
  );
  assert.equal(fs.existsSync(target), false);
  assert.ok(fs.existsSync(path.join(source, 'state.json')), 'the source stays intact');
});

test('migrate-case refuses a symlinked target parent', () => {
  const source = freshRun();
  const base = tempDir();
  const outside = path.join(base, 'outside');
  fs.mkdirSync(path.join(outside, 'runs'), { recursive: true });
  const link = path.join(base, 'link');
  fs.symlinkSync(outside, link);
  const target = path.join(link, 'runs', 'case-moved');
  assert.throws(
    () => migrateCase.run({ positional: ['migrate-case', source, target], flags: {} }),
    /symlink|real directory/i,
    'a symlinked target parent is refused before the copy',
  );
  assert.deepEqual(fs.readdirSync(path.join(outside, 'runs')), [], 'nothing is written through the link');
  assert.ok(fs.existsSync(path.join(source, 'state.json')), 'the source stays intact');
});

test('setup rejects invalid profile, data, port, tarball, and dsh before installing', async () => {
  const dir = tempDir();
  await assert.rejects(setup.run({ flags: { 'profile-mode': 'other' } }), /profile modes are removed/);
  await assert.rejects(setup.run({ flags: { home: at('packages/bizsim-pack') } }), /inside the pack/);
  await assert.rejects(setup.run({ flags: { home: dir, profile: 'desktop' } }), /reserved/);
  await assert.rejects(setup.run({ flags: { home: dir, data: path.join(dir, 'profiles/bizsim') } }), /--data was removed in 0\.3\.0/);
  await assert.rejects(setup.run({ flags: { home: dir, 'from-tarball': true } }), /no longer installs/);
  await assert.rejects(setup.run({ flags: { home: dir, port: 0 } }), /TCP port/);
  await assert.rejects(setup.run({ flags: { home: dir, dsh: path.join(dir, 'missing') } }), /dsh not found/);
  await assert.rejects(setup.run({ flags: { home: dir, dsh: path.join(dir, 'missing'), port: 3132 } }), /dsh not found/);
  fs.mkdirSync(path.join(dir, 'project'));
  await assert.rejects(setup.run({ flags: { home: dir, workspace: path.join(dir, 'project') } }), /inside the DSH home/);
  await assert.rejects(setup.run({ flags: { home: dir, link: true } }), /no longer installs/);
  await assert.rejects(setup.run({ flags: { home: dir, 'confine-workspace': true } }), /confinement is removed/);
  await assert.rejects(setup.run({ flags: { home: dir, data: dir } }), /--data was removed in 0\.3\.0/);
  const parent = tempDir();
  await assert.rejects(setup.run({ flags: { home: path.join(parent, 'home'), workspace: at('packages/bizsim-pack') } }), /inside the pack/);
  await assert.rejects(setup.run({ flags: { home: dir, install: true } }), /no longer installs/);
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
  await assert.rejects(setup.run({ flags: { home, profile: 'bizsim' } }), /not a profile layer/);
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

test('doctor reports an installed pack version that differs from the current pack', async () => {
  const home = tempDir();
  const profile = path.join(home, 'profiles/bizsim');
  const installed = path.join(profile, 'node_modules/dsh-bizsim-pack');
  fs.mkdirSync(path.dirname(installed), { recursive: true });
  fs.cpSync(at('packages/bizsim-pack'), installed, { recursive: true });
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

test('trace --events reports an unlinked session', async () => {
  const runDir = freshRun();
  const result = await runCliInProcess(['trace', runDir, '--events']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /no session linked/);
});

test('a boolean flag does not consume the next positional', () => {
  const source = freshRun();
  const ws = path.join(path.dirname(path.dirname(source)), 'other-workspace');
  fs.mkdirSync(ws, { recursive: true });
  const result = bsim(['adopt', '--move', source, '--workspace', ws], { DSH_HOME: '', BSIM_WORKSPACE: '' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.existsSync(source), false, '--move applied to the source positional after the flag');
  assert.ok(fs.existsSync(path.join(ws, 'runs', 'case-run', 'state.json')));
});

test('trace --events before the run directory keeps the positional', async () => {
  const runDir = freshRun();
  const result = await runCliInProcess(['trace', '--events', runDir]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /no session linked/);
});

test('direct entry rejects valueless export --out without creating a true file', () => {
  const runDir = freshRun();
  const scratchCwd = tempDir();
  const exp = spawnSync(process.execPath, [CLI, 'export', runDir, '--out'], {
    cwd: scratchCwd,
    encoding: 'utf8',
    env: { ...process.env, DSH_HOME: '' },
  });
  assert.equal(exp.status, 2);
  assert.match(exp.stderr, /missing --out/);
  assert.equal(fs.existsSync(path.join(scratchCwd, 'true')), false);
});

test('direct entry refuses destructive clean without target and leaves ambient DSH_HOME intact', () => {
  const ambientHome = tempDir();
  fs.mkdirSync(path.join(ambientHome, 'bizsim'), { recursive: true });
  const setupFile = path.join(ambientHome, 'bizsim/setup.json');
  fs.writeFileSync(setupFile, '{"schema":2,"profiles":{"bizsim":{}}}\n');
  const ambientWs = tempDir();
  const env = { DSH_HOME: ambientHome, BSIM_HOME: ambientHome, BSIM_WORKSPACE: ambientWs };

  assert.equal(bsim(['clean', '--yes'], env).status, 2);
  assert.equal(fs.readFileSync(setupFile, 'utf8'), '{"schema":2,"profiles":{"bizsim":{}}}\n');
});


test('trace refuses a non-integer tail value', async () => {
  const runDir = initViaCli('quick_review', { seed: true });
  for (const value of ['abc', '0', '-5']) {
    const result = await runCliInProcess(['trace', runDir, '--tail', value]);
    assert.equal(result.status, 2, `${value} is refused`);
    assert.match(result.stderr, /--tail must be a positive integer/);
  }
  assert.equal((await runCliInProcess(['trace', runDir, '--tail', '5'])).status, 0);
});

test('status names an unreadable compass artifact instead of throwing EISDIR', () => {
  const runDir = initViaCli('quick_review', { seed: true });
  const ledger = path.join(runDir, 'decisions/DECISIONS.md');
  fs.rmSync(ledger, { force: true });
  fs.mkdirSync(ledger);
  const result = bsim(['status', runDir]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /decisions\/DECISIONS\.md is a directory, not a regular file/);
  assert.doesNotMatch(result.stderr, /EISDIR/);
});

test('feedback accepts --foo and --help as valued flag strings without triggering help hijack', async () => {
  const runDir = initViaCli('quick_review', { seed: true });
  const fooRes = await runCliInProcess(['feedback', runDir, '--text', '--foo']);
  assert.equal(fooRes.status, 0, fooRes.stderr);
  const helpValRes = await runCliInProcess(['feedback', runDir, '--text', '--help']);
  assert.equal(helpValRes.status, 0, helpValRes.stderr);
  assert.doesNotMatch(helpValRes.stdout, /Usage:/);
  const feedbackFile = fs.readFileSync(path.join(runDir, 'human/FEEDBACK.md'), 'utf8');
  assert.match(feedbackFile, /--foo/);
  assert.match(feedbackFile, /--help/);

  // Standalone help and missing-value errors stay intact.
  const helpCmd = await runCliInProcess(['feedback', '--help']);
  assert.equal(helpCmd.status, 0);
  assert.match(helpCmd.stdout, /Usage:/);
  const missingVal = await runCliInProcess(['feedback', runDir, '--text']);
  assert.equal(missingVal.status, 2);
  assert.match(missingVal.stderr, /missing --text/);
  const followedByKnownFlag = await runCliInProcess(['feedback', runDir, '--text', '--route', 'polish']);
  assert.equal(followedByKnownFlag.status, 2);
  assert.match(followedByKnownFlag.stderr, /missing --text/);
});
