import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const PATCH = path.join(ROOT, 'packages/bizsim-pack/cordis.patch.yml');
const CLIENT = path.join(ROOT, 'packages/bizsim-pack/src/client/client.js');

test('the bundle defaults the locale to zh', () => {
  const patch = fs.readFileSync(PATCH, 'utf8');
  assert.match(
    patch,
    /^- id: locale\n  name: '@deepseek-ai\/dsh-client-locale'\n  config:\n    preference: zh$/m,
    'the pack bundle must default the locale entry to zh',
  );
});

test('the client never forces a locale', () => {
  const source = fs.readFileSync(CLIENT, 'utf8');
  assert.doesNotMatch(source, /setLocale\(/, 'the locale service owns the preference; the plugin must not force it');
});
