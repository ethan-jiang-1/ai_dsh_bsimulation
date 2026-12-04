import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Context } from '@deepseek-ai/cordis';
import { LocalCredentialProvider } from '@deepseek-ai/dsh-credentials-local';
import { apply } from '../../../packages/bizsim-pack/src/index.js';
import {
  inheritCredentials,
  installCredentialInheritance,
  refsSectionNames,
} from '../../../packages/bizsim-pack/src/host/credentials.mjs';

/**
 * A fresh DSH home is a new environment: an isolated `DSH_HOME`, a validation
 * home, a probe home. Its credential store starts empty, so the Web client
 * renders the "Add API key" onboarding step even though the same machine
 * already holds a working model credential in the user's default home. These
 * cases mount the real `credentials-local` provider (not a fake seam) so the
 * assertion is the user-visible fact: after the boot's inheritance step, the
 * reference resolves.
 */

const USER_KEY = 'sk-user-environment-fake-key';

function tempRoot(label) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `bsim-credentials-${label}-`));
}

function writeStore(home, body, mode = 0o600) {
  fs.mkdirSync(home, { recursive: true });
  const file = path.join(home, '.credentials.yaml');
  fs.writeFileSync(file, body, { mode });
  return file;
}

function userStore({ key = USER_KEY, extra = '' } = {}) {
  return `version: 1\nrefs:\n  DEEPSEEK_API_KEY: ${key}\n${extra}records:\n`;
}

/** A host context with the real provider mounted on `currentHome`. */
async function bootHost(currentHome) {
  const ctx = new Context();
  await ctx.plugin(LocalCredentialProvider, { path: path.join(currentHome, '.credentials.yaml'), watch: false });
  return ctx;
}

/** Run one case in its own home pair, restoring every environment variable. */
async function withHomes(t, { sourceBody, env = {} }, body) {
  const root = tempRoot('case');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const userHome = path.join(root, 'user-home');
  const currentHome = path.join(root, 'current-home');
  fs.mkdirSync(userHome, { recursive: true });
  fs.mkdirSync(currentHome, { recursive: true });
  if (sourceBody !== undefined) writeStore(userHome, sourceBody);
  const previous = new Map();
  const set = (name, value) => {
    if (!previous.has(name)) previous.set(name, process.env[name]);
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  };
  set('BSIM_CREDENTIALS_HOME', userHome);
  set('BSIM_INHERIT_CREDENTIALS', undefined);
  set('DSH_HOME', currentHome);
  for (const [name, value] of Object.entries(env)) set(name, value);
  t.after(() => {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  return body({ root, userHome, currentHome });
}

/**
 * A host context whose `credentials` seam is replaced, while every other
 * service and the detached provider class stay real. The replacement rides on
 * `get`, which is how the host entry resolves its services.
 */
function withSeam(ctx, seam) {
  return {
    constructor: ctx.constructor,
    logger: ctx.logger,
    get: (name) => (name === 'credentials' ? seam : ctx.get(name)),
    on: (...args) => ctx.on(...args),
    inject: (deps, callback) => ctx.inject(deps, callback),
  };
}

/** A seam that is the real provider except for the one behavior under test. */
function seamOver(real, overrides) {
  const seam = Object.create(Object.create(null, { constructor: { value: real.constructor } }));
  return Object.assign(seam, {
    describe: (name) => real.describe(name),
    resolve: (name) => real.resolve(name),
    set: (name, value) => real.set(name, value),
    ...overrides,
  });
}

test('a fresh home inherits the default home model credential', async (t) => {
  await withHomes(t, { sourceBody: userStore() }, async ({ currentHome }) => {
    const ctx = new Context();
    t.after(() => ctx.fiber.dispose());
    // The host mounts the pack's row and the credentials row as siblings, and
    // the pack row applies first. That ordering is the bug's shape; a repair
    // that samples `ctx.get('credentials')` at apply time is a silent no-op.
    apply(ctx);
    await ctx.plugin(LocalCredentialProvider, { path: path.join(currentHome, '.credentials.yaml'), watch: false });
    const deadline = Date.now() + 2000;
    while (Date.now() < deadline && !(await ctx.credentials.describe('DEEPSEEK_API_KEY')).configured) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    const info = await ctx.credentials.describe('DEEPSEEK_API_KEY');
    assert.equal(info.configured, true, 'the fresh home must resolve the user environment credential');
    assert.equal(info.source, 'file');
    assert.deepEqual(await ctx.credentials.resolve('DEEPSEEK_API_KEY'), { value: USER_KEY, source: 'file' });
  });
});

test('the host parser reads the source value, not a line scanner', async (t) => {
  // A quoted value carrying a colon and a folded block are exactly the shapes a
  // hand-written scanner would mangle; the source must be read by DSH's provider.
  const body = `version: 1\nrefs:\n  DEEPSEEK_API_KEY: "sk-quoted: yes # not a comment"\n  BLOCK_KEY: |\n    sk-line-one\n    sk-line-two\n`;
  await withHomes(t, { sourceBody: body }, async ({ currentHome }) => {
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());
    await installCredentialInheritance(ctx);
    assert.deepEqual(await ctx.credentials.resolve('DEEPSEEK_API_KEY'), {
      value: 'sk-quoted: yes # not a comment', source: 'file',
    });
    assert.deepEqual(await ctx.credentials.resolve('BLOCK_KEY'), { value: 'sk-line-one\nsk-line-two\n', source: 'file' });
  });
});

test('quoted refs keys are inherited', async (t) => {
  // A hand-written store uses YAML quotes; the host provider reads both names, so
  // the candidate scan must propose both too.
  const body = `version: 1\n"refs":\n  "DEEPSEEK_API_KEY": ${USER_KEY}\n  'OPENROUTER_API_KEY': sk-openrouter\n`;
  await withHomes(t, { sourceBody: body }, async ({ currentHome }) => {
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());
    await installCredentialInheritance(ctx);
    for (const name of ['DEEPSEEK_API_KEY', 'OPENROUTER_API_KEY']) {
      const info = await ctx.credentials.describe(name);
      assert.equal(info.configured, true, `${name} must be inherited from a quoted key`);
      assert.equal(info.source, 'file');
    }
    // A double-quoted key may escape a quote; the candidate is the unescaped scalar.
    assert.deepEqual(refsSectionNames('version: 1\nrefs:\n  "A\\"B": sk\n'), ['A"B']);
  });
});

test('an already configured reference is never overwritten', async (t) => {
  await withHomes(t, { sourceBody: userStore() }, async ({ currentHome }) => {
    writeStore(currentHome, userStore({ key: 'sk-current-home-key' }));
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());
    await installCredentialInheritance(ctx);
    assert.deepEqual(await ctx.credentials.resolve('DEEPSEEK_API_KEY'), { value: 'sk-current-home-key', source: 'file' });
  });
});

test('a sign-in record is not copied between environments', async (t) => {
  const body = `version: 1\nrefs:\n  DEEPSEEK_API_KEY: ${USER_KEY}\nrecords:\n  client-connection/browser-session:\n    kind: grant\n    payload:\n      version: 1\n      secret: agent\n`;
  await withHomes(t, { sourceBody: body }, async ({ currentHome }) => {
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());
    await installCredentialInheritance(ctx);
    assert.deepEqual(await ctx.credentials.describeRecord('client-connection/browser-session'), { configured: false, writable: true });
  });
});

test('a home that is its own source is left alone', async (t) => {
  await withHomes(t, { sourceBody: userStore() }, async ({ currentHome }) => {
    process.env.BSIM_CREDENTIALS_HOME = currentHome;
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());
    await installCredentialInheritance(ctx);
    assert.equal(fs.existsSync(path.join(currentHome, '.credentials.yaml')), false);
  });
});

test('opt-out and a missing source are silent no-ops', async (t) => {
  await withHomes(t, { sourceBody: userStore(), env: { BSIM_INHERIT_CREDENTIALS: '0' } }, async ({ currentHome }) => {
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());
    await installCredentialInheritance(ctx);
    assert.equal((await ctx.credentials.describe('DEEPSEEK_API_KEY')).configured, false);
  });
  await withHomes(t, { sourceBody: undefined }, async ({ currentHome, userHome }) => {
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());
    assert.equal((await inheritCredentials(ctx, { sourceHome: path.join(userHome, 'absent') })).reason, 'no-source');
    assert.equal((await ctx.credentials.describe('DEEPSEEK_API_KEY')).configured, false);
  });
});

test('the explicit config wins over the environment', async (t) => {
  await withHomes(
    t,
    { sourceBody: userStore(), env: { BSIM_CREDENTIALS_HOME: '/nonexistent/source' } },
    async ({ userHome, currentHome }) => {
      const ctx = await bootHost(currentHome);
      t.after(() => ctx.fiber.dispose());
      await installCredentialInheritance(ctx, { sourceHome: userHome });
      assert.equal((await ctx.credentials.describe('DEEPSEEK_API_KEY')).configured, true);
    },
  );
});

test('the default source is the OS home store and logs its symbolic label', async (t) => {
  await withHomes(t, { sourceBody: undefined }, async ({ userHome, currentHome }) => {
    const homedir = path.join(userHome, 'os-home');
    writeStore(path.join(homedir, '.dsh'), userStore());
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());
    const lines = [];
    const logged = new Proxy(ctx, { get: (target, key) => (key === 'logger' ? { info: (line) => lines.push(line) } : target[key]) });
    const result = await inheritCredentials(logged, { homedir, env: { DSH_HOME: currentHome } });
    assert.deepEqual(result.copied, ['DEEPSEEK_API_KEY']);
    assert.match(lines[0], /^bizsim: inherited 1 credential reference\(s\) from ~\/\.dsh: DEEPSEEK_API_KEY$/);
    assert.equal(lines[0].includes(USER_KEY), false, 'a log line never carries a value');
  });
});

test('a credential seam that refuses the write does not fail the boot', async (t) => {
  await withHomes(t, { sourceBody: userStore() }, async ({ currentHome }) => {
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());
    const real = ctx.credentials;
    const seam = seamOver(real, { set: async () => { throw new Error('read-only deployment') } });
    const result = await inheritCredentials(withSeam(ctx, seam));
    assert.deepEqual(result, { copied: [], reason: 'nothing-missing' });
    assert.equal((await real.describe('DEEPSEEK_API_KEY')).configured, false);
  });
});

test('a seam that cannot describe a reference leaves the boot alone', async (t) => {
  await withHomes(t, { sourceBody: userStore() }, async ({ currentHome }) => {
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());
    const real = ctx.credentials;
    let writes = 0;
    const seam = seamOver(real, {
      describe: async () => { throw new Error('credential read failed') },
      set: async () => { writes += 1 },
    });
    const result = await inheritCredentials(withSeam(ctx, seam));
    assert.deepEqual(result, { copied: [], reason: 'nothing-missing' });
    assert.equal(writes, 0);
    assert.equal((await real.describe('DEEPSEEK_API_KEY')).configured, false);
  });
});

test('a host without a credential seam is left alone', async () => {
  const ctx = {
    on: () => () => {},
    inject: () => Promise.resolve(),
    get: () => undefined,
  };
  await assert.doesNotReject(installCredentialInheritance(ctx));
});

test('a source store readable beyond its owner is refused', async (t) => {
  await withHomes(t, { sourceBody: userStore() }, async ({ userHome, currentHome }) => {
    fs.chmodSync(path.join(userHome, '.credentials.yaml'), 0o644);
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());
    await installCredentialInheritance(ctx);
    assert.equal((await ctx.credentials.describe('DEEPSEEK_API_KEY')).configured, false);
  });
});

test('the host entry defers the inheritance until the seam is provided', async () => {
  const injected = [];
  const ctx = {
    on: () => () => {},
    inject: (deps) => { injected.push(deps); return Promise.resolve(); },
    get: () => undefined,
  };
  apply(ctx);
  assert.ok(injected.some((deps) => deps.includes('credentials')), `expected a credentials injection, got ${JSON.stringify(injected)}`);
});

test('the candidate scan reads only the refs section', () => {
  const text = [
    'version: 1',
    'refs:',
    '  DEEPSEEK_API_KEY: sk-a',
    '  OPENROUTER_API_KEY: "sk: b # not a comment"',
    '  BLOCK_KEY: |',
    '    sk-line-one',
    '    NESTED_LOOKING: not a ref',
    '  # a comment is not a reference',
    'records:',
    '  client-connection/browser-session:',
    '    kind: grant',
    '    payload:',
    '      secret: agent',
    '',
  ].join('\n');
  assert.deepEqual(refsSectionNames(text), ['DEEPSEEK_API_KEY', 'OPENROUTER_API_KEY', 'BLOCK_KEY']);
  assert.deepEqual(refsSectionNames('version: 1\nrecords:\n  NEXT_KEY: x\n'), []);
});

test('a context with no credential seam copies nothing', async () => {
  const ctx = { get: () => undefined };
  assert.deepEqual(await inheritCredentials(ctx, { env: {} }), { copied: [], reason: 'no-seam' });
});

test('a logger that throws cannot break the boot or the copy', async (t) => {
  await withHomes(t, { sourceBody: userStore() }, async ({ currentHome }) => {
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());
    const real = ctx.credentials;
    // The refused write logs a warning; this logger refuses even that.
    const seam = seamOver(real, { set: async () => { throw new Error('read-only deployment') } });
    const hostile = {
      constructor: ctx.constructor,
      get: (name) => (name === 'credentials' ? seam : ctx.get(name)),
      logger: { warn: () => { throw new Error('logger is closed') }, info: () => { throw new Error('logger is closed') } },
    };
    assert.deepEqual(await inheritCredentials(hostile), { copied: [], reason: 'nothing-missing' });
  });
});

test('an installer whose inheritance throws logs and keeps the boot alive', async () => {
  const logged = [];
  const child = {
    get: () => { throw new Error('seam probe failed') },
    logger: {
      warn: (line) => {
        logged.push(line);
        throw new Error('logger is closed');
      },
    },
  };
  const ctx = { inject: (deps, callback) => callback(child) };
  await installCredentialInheritance(ctx, { inherit: true });
  assert.match(logged[0], /^bizsim: credential inheritance skipped \(seam probe failed\)$/);
});

test('a detached source store that fails to dispose still yields its values', async (t) => {
  await withHomes(t, { sourceBody: userStore() }, async ({ currentHome, userHome }) => {
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());
    const real = ctx.credentials;
    const disposable = {
      constructor: class {
        constructor() {
          this.credentials = { describe: async () => ({ configured: true }), resolve: async () => ({ value: 'sk-detached' }) };
          this.fiber = { dispose: async () => { throw new Error('dispose failed') } };
        }

        plugin() { return Promise.resolve() }
      },
      get: (name) => (name === 'credentials' ? seamOver(real, {}) : ctx.get(name)),
    };
    const result = await inheritCredentials(disposable, { sourceHome: userHome });
    assert.deepEqual(result.copied, ['DEEPSEEK_API_KEY']);
  });
});

test('unusable Context or Provider constructors degrade cleanly to unreadable-source without leaking secrets', async (t) => {
  await withHomes(t, { sourceBody: userStore() }, async ({ currentHome, userHome }) => {
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());
    const real = ctx.credentials;

    // Case 1: non-constructible Context or Provider constructor
    const warnings = [];
    const bareSeam = Object.assign(Object.create(null), {
      describe: (name) => real.describe(name),
      resolve: (name) => real.resolve(name),
      set: (name, value) => real.set(name, value),
    });
    const noCtorCtx = Object.create(null);
    noCtorCtx.get = (name) => (name === 'credentials' ? bareSeam : ctx.get(name));
    noCtorCtx.logger = { warn: (line) => warnings.push(line) };
    const r1 = await inheritCredentials(noCtorCtx, { sourceHome: userHome });
    assert.deepEqual(r1, { copied: [], reason: 'unreadable-source' });
    assert.match(warnings[0] ?? '', /host credential provider constructor is unavailable/);
    assert.equal((warnings[0] ?? '').includes(USER_KEY), false);

    // Case 2: detached store mounts plugin without exposing describe/resolve
    const warnings2 = [];
    let disposed = 0;
    const incompleteStoreCtx = {
      constructor: class {
        constructor() {
          this.credentials = {};
          this.fiber = { dispose: async () => { disposed += 1; } };
        }
        plugin() { return Promise.resolve(); }
      },
      get: (name) => (name === 'credentials' ? seamOver(real, {}) : ctx.get(name)),
      logger: { warn: (line) => warnings2.push(line) },
    };
    const r2 = await inheritCredentials(incompleteStoreCtx, { sourceHome: userHome });
    assert.deepEqual(r2, { copied: [], reason: 'unreadable-source' });
    assert.equal(disposed, 1, 'detached store fiber must still dispose on validation failure');
    assert.match(warnings2[0] ?? '', /detached credential store did not expose describe\/resolve/);
    assert.equal((warnings2[0] ?? '').includes(USER_KEY), false);
  });
});

test('inheritCredentials falls back to BSIM_HOME and expands ~ in BSIM_CREDENTIALS_HOME and sourceHome', async (t) => {
  await withHomes(t, { sourceBody: undefined }, async ({ userHome, currentHome }) => {
    const fakeOsHome = path.join(userHome, 'os-home');
    writeStore(path.join(fakeOsHome, '.dsh'), userStore());
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());

    const rBsimHome = await inheritCredentials(ctx, {
      homedir: fakeOsHome,
      env: { BSIM_HOME: currentHome },
    });
    assert.deepEqual(rBsimHome, { copied: ['DEEPSEEK_API_KEY'], reason: 'inherited' });
    assert.equal((await ctx.credentials.describe('DEEPSEEK_API_KEY')).configured, true);
  });

  await withHomes(t, { sourceBody: undefined }, async ({ userHome, currentHome }) => {
    const fakeOsHome = path.join(userHome, 'os-home');
    writeStore(path.join(fakeOsHome, '.dsh'), userStore());
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());

    const rTildeEnv = await inheritCredentials(ctx, {
      homedir: fakeOsHome,
      env: { DSH_HOME: currentHome, BSIM_CREDENTIALS_HOME: '~/.dsh' },
    });
    assert.deepEqual(rTildeEnv, { copied: ['DEEPSEEK_API_KEY'], reason: 'inherited' });
  });

  await withHomes(t, { sourceBody: undefined }, async ({ userHome, currentHome }) => {
    const fakeOsHome = path.join(userHome, 'os-home');
    writeStore(path.join(fakeOsHome, 'custom-creds'), userStore());
    const ctx = await bootHost(currentHome);
    t.after(() => ctx.fiber.dispose());

    const rTildeOpt = await inheritCredentials(ctx, {
      homedir: fakeOsHome,
      home: currentHome,
      sourceHome: '~/custom-creds',
    });
    assert.deepEqual(rTildeOpt, { copied: ['DEEPSEEK_API_KEY'], reason: 'inherited' });
  });
});
