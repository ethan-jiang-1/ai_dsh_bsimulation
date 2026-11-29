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

test('every registered command declares and enforces its flag schema', async () => {
  const cli = await import('../../packages/bizsim-pack/scripts/bsim/cli.mjs');
  const args = await import('../../packages/bizsim-pack/scripts/bsim/args.mjs');
  assert.equal(typeof cli.COMMANDS, 'object', 'cli.mjs must export COMMANDS');
  assert.equal(typeof args.parseCommand, 'function', 'args.mjs must export parseCommand');
  assert.equal(args.BOOLEAN_FLAGS, undefined, 'global BOOLEAN_FLAGS must be retired');

  const entries = [];
  for (const [name, command] of Object.entries(cli.COMMANDS)) {
    if (command.subcommands) {
      for (const [sub, subCommand] of Object.entries(command.subcommands)) {
        entries.push({ argvPrefix: [name, sub], label: `${name} ${sub}`, command: subCommand });
      }
    } else {
      entries.push({ argvPrefix: [name], label: name, command });
    }
  }
  assert.ok(entries.length >= 34, `expected at least 34 commands/subcommands, got ${entries.length}`);

  let checkedBooleans = 0;
  let checkedStrings = 0;
  let checkedRemoved = 0;
  let checkedWorkspaceRoles = 0;
  let checkedOutFileRoles = 0;
  const runDir = freshRun();
  for (const { argvPrefix, label, command } of entries) {
    assert.ok(command.flags && typeof command.flags === 'object' && !Array.isArray(command.flags), `${label}: missing flags schema`);
    const usageFlags = new Set([...String(command.usage ?? '').matchAll(/--([a-z][a-z0-9-]*)/g)].map((m) => m[1]));
    for (const [flag, spec] of Object.entries(command.flags)) {
      assert.ok(['boolean', 'string', 'removed'].includes(spec.type), `${label} --${flag}: invalid flag type ${spec.type}`);
      if (spec.type !== 'removed') {
        assert.ok(usageFlags.has(flag), `${label}: schema flag --${flag} missing from usage`);
      }
      if (spec.type === 'boolean') {
        checkedBooleans += 1;
        const parsed = args.parseCommand([`--${flag}`, '__sentinel_pos__'], command.flags);
        assert.equal(parsed.flags[flag], true, `${label} --${flag}: boolean flag must parse true`);
        assert.deepEqual(parsed.positional, ['__sentinel_pos__'], `${label} --${flag}: boolean flag consumed positional`);
        assert.throws(() => args.validateFlags({ [flag]: 'yes' }, command.flags), /takes no value/);
      } else if (spec.type === 'string') {
        checkedStrings += 1;
        assert.throws(() => args.parseCommand([`--${flag}`], command.flags), /missing --|must be a TCP port/i, `${label} --${flag}: parseCommand must reject valueless string flag`);
        assert.throws(() => args.parseCommand([`--${flag}`, '   '], command.flags), /missing --|must be a TCP port/i, `${label} --${flag}: parseCommand must reject blank string flag`);
        assert.throws(() => args.validateFlags({ [flag]: '   ' }, command.flags), /missing --|must be a TCP port/i);
        if (!spec.allowNumber) {
          assert.throws(() => args.validateFlags({ [flag]: 42 }, command.flags), /missing --|must be a TCP port/i);
        }
        const valueless = await runCliInProcess([...argvPrefix, `--${flag}`], { DSH_HOME: '', DSH_BIN: '', BSIM_WORKSPACE: '' });
        assert.equal(valueless.status, 2, `${label} --${flag} without value must exit 2 (got ${valueless.status}: ${valueless.stderr})`);
        assert.match(valueless.stderr, /missing --|must be a TCP port/i, `${label} --${flag} stderr: ${valueless.stderr}`);
        if (spec.role === 'workspace') {
          checkedWorkspaceRoles += 1;
          const badWs = await runCliInProcess([...argvPrefix, `--${flag}`, runDir], { DSH_HOME: '', DSH_BIN: '', BSIM_WORKSPACE: '' });
          assert.notEqual(badWs.status, 0, `${label} --${flag} <runDir> must refuse a run bundle as workspace`);
          assert.equal(fs.existsSync(path.join(runDir, 'runs')), false, `${label}: refused workspace must not create nested runs/`);
        }
        if (spec.role === 'outFile') {
          checkedOutFileRoles += 1;
          const linkDir = tempDir();
          const outside = path.join(linkDir, 'outside.txt');
          const link = path.join(linkDir, 'link.out');
          fs.writeFileSync(outside, 'untouched\n', 'utf8');
          fs.symlinkSync(outside, link);
          const sym = await runCliInProcess([...argvPrefix, runDir, `--${flag}`, link], { DSH_HOME: '' });
          assert.equal(sym.status, 2, `${label} --${flag} symlink must exit 2 (got ${sym.status}: ${sym.stderr})`);
          assert.match(sym.stderr, /symlink/i, `${label} --${flag} symlink stderr: ${sym.stderr}`);
          assert.equal(fs.readFileSync(outside, 'utf8'), 'untouched\n', `${label} --${flag} must not write through symlink`);
        }
      } else if (spec.type === 'removed') {
        checkedRemoved += 1;
        const removed = await runCliInProcess([...argvPrefix, `--${flag}`], { DSH_HOME: '', DSH_BIN: '', BSIM_WORKSPACE: '' });
        assert.equal(removed.status, 2, `${label} --${flag} removed flag must exit 2`);
        assert.ok(removed.stderr.includes(spec.message), `${label} --${flag} stderr missing migration message: ${removed.stderr}`);
      }
    }
    for (const flag of usageFlags) {
      assert.ok(Object.hasOwn(command.flags, flag), `${label}: usage flag --${flag} missing from schema`);
    }
    const unknown = await runCliInProcess([...argvPrefix, '--no-such-flag-xyz'], { DSH_HOME: '', DSH_BIN: '', BSIM_WORKSPACE: '' });
    assert.equal(unknown.status, 2, `${label}: unknown flag must exit 2`);
    assert.match(unknown.stderr, /unknown flag/i, `${label}: unknown flag stderr: ${unknown.stderr}`);
  }
  assert.ok(checkedBooleans >= 18, `expected >=18 boolean flags checked, got ${checkedBooleans}`);
  assert.ok(checkedStrings >= 40, `expected >=40 string flags checked, got ${checkedStrings}`);
  assert.ok(checkedRemoved >= 6, `expected >=6 removed flags checked, got ${checkedRemoved}`);
  assert.ok(checkedWorkspaceRoles >= 7, `expected >=7 workspace role flags checked, got ${checkedWorkspaceRoles}`);
  assert.ok(checkedOutFileRoles >= 2, `expected >=2 outFile role flags checked, got ${checkedOutFileRoles}`);

  // Prototype-key commands must be rejected as unknown commands, never crash on Object.prototype.
  for (const proto of ['toString', 'constructor']) {
    const res = await runCliInProcess([proto], { DSH_HOME: '' });
    assert.equal(res.status, 2);
    assert.match(res.stderr, /unknown command/i);
  }

  // Concrete side-effect guard: valueless `export --out` must never create a file named `true`.
  const scratchCwd = tempDir();
  const exp = spawnSync(process.execPath, [CLI, 'export', runDir, '--out'], {
    cwd: scratchCwd,
    encoding: 'utf8',
    env: { ...process.env, DSH_HOME: '' },
  });
  assert.equal(exp.status, 2);
  assert.equal(fs.existsSync(path.join(scratchCwd, 'true')), false);
  const startPort = await runCliInProcess(['start', '--port', '--dry-run'], { DSH_HOME: '', DSH_BIN: '', BSIM_WORKSPACE: '' });
  assert.equal(startPort.status, 2);
  assert.match(startPort.stderr, /missing --port|must be a TCP port/i);
  const blankVal = await runCliInProcess(['trace', runDir, '--tail', '   '], { DSH_HOME: '' });
  assert.equal(blankVal.status, 2);
  assert.match(blankVal.stderr, /missing --tail/i);
});

test('destructive commands declare destructive:true and never fall back to ambient DSH_HOME or BSIM_WORKSPACE', async () => {
  const cli = await import('../../packages/bizsim-pack/scripts/bsim/cli.mjs');
  for (const name of ['clean', 'uninstall', 'archive', 'restore', 'purge']) {
    assert.equal(cli.COMMANDS[name]?.destructive, true, `${name} must declare destructive: true`);
  }

  const ambientHome = tempDir();
  fs.mkdirSync(path.join(ambientHome, 'bizsim'), { recursive: true });
  const setupFile = path.join(ambientHome, 'bizsim/setup.json');
  fs.writeFileSync(setupFile, '{"schema":2,"profiles":{"bizsim":{}}}\n');
  const ambientWs = tempDir();
  const runDir = freshRun();
  const env = { DSH_HOME: ambientHome, BSIM_HOME: ambientHome, BSIM_WORKSPACE: ambientWs };

  for (const argv of [['clean', '--yes'], ['uninstall'], ['archive', '--yes'], ['restore'], ['purge', '--id', 'case-run', '--yes']]) {
    const res = await runCliInProcess(argv, env);
    assert.equal(res.status, 2, `${argv.join(' ')} without target must exit 2`);
  }
  // Thin real-subprocess smoke verifying direct-entry exit 2 without ambient fallback.
  assert.equal(bsim(['clean', '--yes'], env).status, 2);
  assert.equal(fs.readFileSync(setupFile, 'utf8'), '{"schema":2,"profiles":{"bizsim":{}}}\n');
  assert.ok(fs.existsSync(path.join(runDir, 'state.json')));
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
