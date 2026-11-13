import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PATCH = path.join(ROOT, 'packages/bizsim-pack/cordis.patch.yml');
const CLIENT = path.join(ROOT, 'packages/bizsim-pack/src/client/client.js');

test('the bundle sets a Chinese locale base that a profile or user preference overrides', () => {
  const patch = fs.readFileSync(PATCH, 'utf8');
  assert.match(
    patch,
    /^- id: locale\n  name: '@deepseek-ai\/dsh-client-locale'\n  config:\n    preference: zh$/m,
    'the bundle must set the Chinese base (D117); a profile or user preference wins',
  );
  assert.doesNotMatch(patch, /\bsetLocale\b/, 'the base is a default, not a forced locale');
});

test('the client registers both dictionaries and never forces a locale', () => {
  const source = fs.readFileSync(CLIENT, 'utf8');
  assert.match(source, /ctx\.locale\.register\(NS, \{ zh: ZH, en: EN \}\)/, 'the client must register both dictionaries');
  assert.match(source, /function localeOf\(/, 'the client reads the host locale');
  assert.doesNotMatch(source, /setLocale\(/, 'the locale service owns the preference; the plugin must not force it');
});
