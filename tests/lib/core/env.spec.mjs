import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_PORT,
  dshInvocation,
  dshVersion,
  profileManifest,
  expandHome,
  inside,
  isGlobalHome,
  readSetup,
  readSetupRegistry,
  removeSetup,
  resolveHome,
  resolveSetupProfile,
  setupProfiles,
} from '../../../packages/bizsim-pack/scripts/bsim/env.mjs';

function home() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-env-'));
}

function record(profile = 'bizsim', overrides = {}) {
  return {
    home: '/tmp/home',
    profile,
    casesRoot: '/tmp/cases',
    workspaceDocuments: '/tmp/workspace',
    binDir: '/tmp/bin',
    installSpec: 'file:/tmp/pack',
    port: DEFAULT_PORT,
    pack: { name: 'dsh-bizsim-pack', version: '0.1.6', digest: 'a'.repeat(64) },
    ...overrides,
  };
}

function writeRegistry(dir, value) {
  fs.mkdirSync(path.join(dir, 'bizsim'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'bizsim/setup.json'), `${JSON.stringify(value, null, 2)}\n`);
}

test('resolveHome follows flags, env, and the default', () => {
  const dir = home();
  assert.equal(resolveHome({ home: dir }), path.resolve(dir));
  const previousHome = process.env.DSH_HOME;
  const previousBsim = process.env.BSIM_HOME;
  try {
    process.env.DSH_HOME = dir;
    delete process.env.BSIM_HOME;
    assert.equal(resolveHome({}), path.resolve(dir));
    process.env.BSIM_HOME = path.join(dir, 'bsim');
    assert.equal(resolveHome({}), path.resolve(dir, 'bsim'));
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previousHome;
    if (previousBsim === undefined) delete process.env.BSIM_HOME;
    else process.env.BSIM_HOME = previousBsim;
  }
  assert.equal(expandHome('~'), path.resolve(os.homedir()));
  assert.equal(expandHome('~nobody'), '~nobody');
  assert.equal(isGlobalHome(path.join(os.homedir(), '.dsh')), true);
  assert.equal(isGlobalHome(dir), false);
});

test('setup registry accepts schema 1 and schema 2 and names invalid records', () => {
  const dir = home();
  const one = record();
  writeRegistry(dir, { schema: 1, ...one });
  const legacy = readSetupRegistry(dir);
  assert.equal(legacy.schema, 1);
  assert.deepEqual(setupProfiles(dir).map((row) => row.profile), ['bizsim']);

  writeRegistry(dir, { schema: 2, profiles: { bizsim: one, other: record('other') } });
  const registry = readSetupRegistry(dir);
  assert.equal(registry.schema, 2);
  assert.deepEqual(setupProfiles(dir).map((row) => row.profile), ['bizsim', 'other']);
  assert.equal(readSetup(dir, 'other').profile, 'other');
  assert.equal(resolveSetupProfile(dir, null), 'bizsim');

  const invalid = [
    [[], /expected an object/],
    [{ schema: 3 }, /unsupported schema/],
    [{ schema: 2 }, /needs a profiles object/],
    [{ schema: 2, profiles: { 'bad/key': one } }, /invalid profile key/],
    [{ schema: 2, profiles: { other: one } }, /does not name that profile/],
    [{ schema: 2, profiles: { bizsim: record('bizsim', { port: 0 }) } }, /port must be an integer/],
    [{ schema: 2, profiles: { bizsim: record('bizsim', { pack: { name: 'x' } }) } }, /pack must name/],
    [{ schema: 2, profiles: { bizsim: record('bizsim', { profileMode: 'other' }) } }, /profileMode/],
    [{ schema: 2, profiles: { bizsim: record('bizsim', { workspaceConfined: 'yes' }) } }, /workspaceConfined/],
    [{ schema: 2, profiles: { bizsim: record('bizsim', { dshArgs: [1] }) } }, /dshArgs/],
  ];
  for (const [value, pattern] of invalid) {
    writeRegistry(dir, value);
    assert.throws(() => readSetupRegistry(dir), pattern);
  }
});

test('removeSetup removes one profile, all profiles, or reports nothing', () => {
  const dir = home();
  assert.deepEqual(removeSetup(dir, null).removed, []);
  writeRegistry(dir, { schema: 2, profiles: { bizsim: record(), other: record('other') } });
  assert.deepEqual(removeSetup(dir, null).removed, ['*']);
  writeRegistry(dir, { schema: 2, profiles: { bizsim: record(), other: record('other') } });
  assert.deepEqual(removeSetup(dir, 'missing').removed, []);
  assert.deepEqual(removeSetup(dir, 'other').removed, ['other']);
  assert.deepEqual(Object.keys(readSetupRegistry(dir).profiles), ['bizsim']);
  assert.deepEqual(removeSetup(dir, 'bizsim').removed, ['bizsim']);
  assert.equal(fs.existsSync(path.join(dir, 'bizsim/setup.json')), false);
});

test('dshInvocation distinguishes ts, mjs, and a bare command', () => {
  assert.equal(dshInvocation({ dsh: 'dsh.ts' }).file, process.execPath);
  assert.deepEqual(dshInvocation({ dsh: 'dsh.ts' }).args, ['--import', 'tsx/esm', 'dsh.ts']);
  assert.deepEqual(dshInvocation({ dsh: 'dsh.mjs' }).args, ['dsh.mjs']);
  assert.deepEqual(dshInvocation({ dsh: 'dsh' }), { file: 'dsh', args: [] });
  assert.equal(inside('/a', '/a/b'), true);
  assert.equal(inside('/a', '/a'), true);
  assert.equal(inside('/a', '/b'), false);
});


test('missing setup/profile values return empty instead of throwing', () => {
  const dir = home();
  assert.deepEqual(setupProfiles(dir), []);
  assert.equal(profileManifest(dir, 'bizsim'), null);
  assert.equal(dshVersion({ file: path.join(dir, 'missing-dsh'), args: [] }), null);
});
