import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Context } from '@deepseek-ai/cordis';
import Loader from '@deepseek-ai/cordis-plugin-loader';
import * as host from '../../packages/bizsim-pack/src/index.js';

/**
 * REAL composition, in process: the pack is loaded by the real Cordis Loader
 * from a `cordis.yml` row that names the package, not by importing `apply` and
 * calling it. DSH policy: "Hand-built `ctx.plugin(...)` suites are insufficient
 * — boot test-only `cordis.yml` through Loader and app/process, mock only
 * external services, and assert model-visible, durable, or user-visible output."
 *
 * The `loader.internal.import` stub is a whitelist: only the pack and the
 * fixture services it needs resolve, and anything else fails loud, so this test
 * also pins the module face the row is allowed to reach.
 *
 * What this proves: the row's config reaches its consumer (the registered
 * workspace leaf and the durable host log) and a malformed row value fails the
 * load. What it does not prove: a model turn, the shipped tarball, or the Web
 * profile — those stay with `pack-install` and the replay lane.
 */

const PACK = path.resolve(import.meta.dirname, '../../packages/bizsim-pack');
const HOST_ENTRY = path.join(PACK, 'src/index.js');

/** Services the host bootstrap needs, provided by a fixture module the row mounts. */
const SERVICES_FIXTURE = `
export const name = 'test-services'
export const inject = []
export async function apply(ctx) {
  const created = []
  ctx.provide('__created', created)
  ctx.provide('workspaceRegistry', {
    async initializeDefault(prepare) {
      const dir = await prepare()
      created.push(dir)
      return { id: 'ws-1', path: dir, title: 'stub' }
    },
    list: () => [],
  })
  ctx.provide('sessions', { list: () => [] })
}
`;

function writeFixture(root, { directoryName, logDir }) {
  const fixtureDir = path.join(root, 'fixture');
  fs.mkdirSync(fixtureDir, { recursive: true });
  const servicesFile = path.join(fixtureDir, 'services.mjs');
  fs.writeFileSync(servicesFile, SERVICES_FIXTURE, 'utf8');
  const configFile = path.join(fixtureDir, 'cordis.yml');
  fs.writeFileSync(configFile, [
    '- name: ./services.mjs',
    '- name: dsh-bizsim-pack',
    '  config:',
    `    hostLog:`,
    `      logDir: ${JSON.stringify(logDir)}`,
    '    credentials:',
    '      enabled: false',
    '    defaultWorkspace:',
    `      enabled: true`,
    `      home: ${JSON.stringify(path.join(root, 'home'))}`,
    `      documentsDir: ${JSON.stringify(path.join(root, 'documents'))}`,
    `      directoryName: ${JSON.stringify(directoryName)}`,
    '',
  ].join('\n'), 'utf8');
  return { configFile, servicesFile };
}

async function boot({ configText = null, servicesFixture = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-loader-'));
  const logDir = path.join(root, 'logs');
  const { configFile, servicesFile } = servicesFixture
    ? writeFixture(root, { directoryName: 'acme-bsim-workspace', logDir })
    : { configFile: path.join(root, 'cordis.yml'), servicesFile: null };
  if (configText !== null) fs.writeFileSync(configFile, configText, 'utf8');

  const ctx = new Context();
  ctx.baseUrl = pathToFileURL(root).href + '/';
  await ctx.plugin(Loader);
  const { Include } = await import('../../vendor/dsh/vendor/include/lib/index.js');
  ctx.loader.builtins.include = Include;

  const modules = new Map([['dsh-bizsim-pack', host]]);
  if (servicesFile) modules.set('./services.mjs', await import(pathToFileURL(servicesFile).href));
  ctx.loader.internal = {
    version: 'v2',
    async import(specifier) {
      if (!modules.has(specifier)) throw new Error(`unexpected Loader import: ${specifier}`);
      return modules.get(specifier);
    },
  };
  await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configFile).href } });
  await ctx.loader.await();
  for (const entry of ctx.loader.entries()) await entry.fiber?.await();
  return { ctx, root, logDir };
}

test('the real Loader boots the package row and its config reaches the workspace consumer', async () => {
  const { ctx, root } = await boot();
  try {
    const created = ctx.get('__created') ?? [];
    assert.equal(created.length, 1, `bootstrap must register one workspace, saw ${created.length}`);
    assert.equal(path.basename(created[0]), 'acme-bsim-workspace', 'directoryName from the row selects the leaf');
  } finally {
    await ctx.fiber.dispose();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('the real Loader boots the package row and hostLog.logDir receives the durable record', async () => {
  const { ctx, root, logDir } = await boot();
  try {
    ctx.logger('bizsim:test').info('loader composition probe');
    const file = path.join(logDir, 'bizsim-host.jsonl');
    assert.ok(fs.existsSync(file), `expected durable host log at ${file}`);
    const rows = fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
    assert.ok(rows.some((row) => row.name === 'bizsim:test'), 'the exporter must keep bizsim:* records');
  } finally {
    await ctx.fiber.dispose();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a wrong-typed row value fails the load instead of being silently accepted', async () => {
  const configText = ['- name: dsh-bizsim-pack', '  config:', '    credentials:', "      enabled: 'no'", ''].join('\n');
  await assert.rejects(boot({ configText, servicesFixture: false }), (error) => {
    assert.match(String(error?.message ?? error), /credentials\.enabled.*expected boolean/,
      `expected a load-time type error, got: ${error?.message ?? error}`);
    return true;
  });
});

test('an unknown row key fails the load and names the key', async () => {
  const configText = ['- name: dsh-bizsim-pack', '  config:', "    defaultWorkspac:", '      directoryName: x', ''].join('\n');
  await assert.rejects(boot({ configText, servicesFixture: false }), (error) => {
    assert.match(String(error?.message ?? error), /defaultWorkspac/, `expected an unknown-key error, got: ${error?.message ?? error}`);
    return true;
  });
});

test('the row performance contract names the entry the fixture is loaded from', () => {
  // The whitelist above resolves the pack namespace by package name, which is
  // the row's `name:` value. A move of the entry file would leave the row
  // pointing at a module the Loader cannot import.
  assert.equal(fs.existsSync(HOST_ENTRY), true);
  assert.equal(JSON.parse(fs.readFileSync(path.join(PACK, 'package.json'), 'utf8')).exports['.'], './src/index.js');
});
