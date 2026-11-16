import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../../helpers/run.mjs';
import { buildMarketIndex, inlineIcon } from '../../../tools/release/market-index.mjs';

const PACK = path.join(ROOT, 'packages/bizsim-pack');
const manifest = JSON.parse(fs.readFileSync(path.join(PACK, 'package.json'), 'utf8'));
const locales = Object.fromEntries(['en', 'zh'].map((lang) => [lang,
  JSON.parse(fs.readFileSync(path.join(PACK, 'locale', `${lang}.json`), 'utf8'))]));
const VALIDATOR = path.join(ROOT, 'vendor/dsh/packages/util/plugin-market-index/src/index.ts');

/** Run the pinned host's own index validator against a document (source via tsx). */
function validateWithHost(document) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-market-')), 'index.json');
  fs.writeFileSync(file, JSON.stringify(document));
  const script = `
    import fs from 'node:fs';
    const m = await import(${JSON.stringify(VALIDATOR)});
    const doc = JSON.parse(fs.readFileSync(${JSON.stringify(file)}, 'utf8'));
    const parsed = m.parseMarketIndex(doc, 'https://market.example/index.json');
    const target = m.marketInstallTarget(parsed.plugins[0].name, parsed.plugins[0].versions[0]);
    process.stdout.write(JSON.stringify({ plugins: parsed.plugins.length, target }));
  `;
  const result = spawnSync(process.execPath, ['--import', 'tsx/esm', '--input-type=module', '-e', script], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 120000,
    // The child imports vendor TS; coverage of the host's source is not ours.
    env: { ...process.env, NODE_V8_COVERAGE: '' },
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('a generated index validates against the pinned host and installs a version', () => {
  const index = buildMarketIndex({ manifest, locales, publishedAt: 1762000000 });
  const checked = validateWithHost(index);
  assert.equal(checked.plugins, 1);
  assert.deepEqual(checked.target, { spec: `${manifest.name}@${manifest.version}` });
});

test('the listed version copies the manifest engine range and names npm as its source', () => {
  const index = buildMarketIndex({ manifest, locales, publishedAt: 1762000000 });
  const plugin = index.plugins[0];
  assert.equal(plugin.name, manifest.name);
  assert.equal(plugin['dist-tags'].latest, manifest.version);
  assert.equal(plugin.versions[0].engines.dsh, manifest.engines.dsh);
  assert.deepEqual(plugin.versions[0].source, { type: 'npm' });
  assert.equal(plugin.author, manifest.author);
  assert.equal(plugin.repository.url, manifest.repository.url.replace(/^git\+/, '').replace(/\.git$/, ''));
});

test('the index carries an inline icon and declared market metadata', () => {
  const icon = inlineIcon(path.join(PACK, 'icon.svg'));
  const index = buildMarketIndex({ manifest, locales, publishedAt: 1762000000, icon });
  const plugin = index.plugins[0];
  assert.match(plugin.icon, /^data:image\/svg\+xml;base64,/);
  assert.equal(index.metadata.categories[plugin.metadata.category].title.en, 'Business planning');
  for (const label of plugin.metadata.labels) assert.equal(typeof index.metadata.labels[label].title, 'object', `undeclared label ${label}`);
  assert.equal(index.metadata.sortKeys.published.order, 'desc');
  assert.match(index.metadata.sortKeys.published.title.en, /Published/);
  validateWithHost(index);
});

test('the index carries the localized title and description the market shows', () => {
  const index = buildMarketIndex({ manifest, locales, publishedAt: 1762000000 });
  assert.equal(index.plugins[0].title.en, locales.en.meta.title);
  assert.equal(index.plugins[0].title.zh, locales.zh.meta.title);
  assert.equal(index.plugins[0].description.zh, locales.zh.meta.description);
});

test('a committed market-index.json matches the manifest when it exists', () => {
  const file = path.join(ROOT, 'market-index.json');
  if (!fs.existsSync(file)) return;
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  validateWithHost(doc);
  const plugin = doc.plugins.find((item) => item.name === manifest.name);
  assert.ok(plugin, 'market-index.json does not list the pack');
  const version = plugin.versions.find((item) => item.version === manifest.version);
  assert.ok(version, `market-index.json lists no version ${manifest.version}`);
  assert.equal(version.engines.dsh, manifest.engines.dsh);
});

test('a manifest without engines.dsh cannot be listed', () => {
  const bare = { ...manifest, engines: { node: manifest.engines.node } };
  assert.throws(() => buildMarketIndex({ manifest: bare, locales, publishedAt: 1762000000 }), /engines\.dsh/);
});

test('a missing or non-integer publish time is refused', () => {
  assert.throws(() => buildMarketIndex({ manifest, locales, publishedAt: 1.5 }), /publishedAt/);
  assert.throws(() => buildMarketIndex({ manifest, locales }), /publishedAt/);
});
