import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const PATCH = path.join(ROOT, 'packages/bizsim-pack/cordis.patch.yml');
const CLIENT = path.join(ROOT, 'packages/bizsim-pack/src/client/client.js');

test('the bundle leaves locale choice to the profile', () => {
  const patch = fs.readFileSync(PATCH, 'utf8');
  assert.doesNotMatch(
    patch,
    /^- id: locale\n  name: '@deepseek-ai\/dsh-client-locale'\n  config:\n    preference: zh$/m,
    'the shared bundle must not force a locale; dedicated setup adds it per profile',
  );
});

test('the client never forces a locale', () => {
  const source = fs.readFileSync(CLIENT, 'utf8');
  assert.doesNotMatch(source, /setLocale\(/, 'the locale service owns the preference; the plugin must not force it');
});
