import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PATCH = path.join(ROOT, 'packages/bizsim-pack/cordis.patch.yml');
const CLIENT = path.join(ROOT, 'packages/bizsim-pack/client/client.js');

test('the bundle sets a Chinese locale base that a profile or user preference overrides', () => {
  const patch = fs.readFileSync(PATCH, 'utf8');
  assert.match(
    patch,
    /^- id: locale\n  name: '@deepseek-ai\/dsh-client-locale'\n  config:\n    preference: zh$/m,
    'the bundle must set the Chinese base (R-005); a profile or user preference wins',
  );
  assert.doesNotMatch(patch, /\bsetLocale\b/, 'the base is a default, not a forced locale');
});

test('the client registers both dictionaries and never forces a locale', () => {
  const source = fs.readFileSync(CLIENT, 'utf8');
  assert.match(source, /ctx\.locale\.register\(NS,\s*\{\s*zh:\s*ZH,\s*en:\s*EN,?\s*\}\)/, 'the client must register both dictionaries');
  assert.match(source, /function localeOf\(/, 'the client reads the host locale');
  assert.doesNotMatch(source, /setLocale\(/, 'the locale service owns the preference; the plugin must not force it');
});

test('upstream @deepseek-ai/dsh-client-locale Config schema exposes only preference so wholesale row override is safe', async () => {
  const { Config } = await import('@deepseek-ai/dsh-client-locale');
  assert.ok(Config && typeof Config.dict === 'object', 'expected Schemastery object Config on @deepseek-ai/dsh-client-locale');
  assert.deepEqual(
    Object.keys(Config.dict),
    ['preference'],
    'upstream locale Config gained or renamed fields; review cordis.patch.yml wholesale - id: locale override',
  );
});
