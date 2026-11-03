import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { at } from '../helpers/paths.mjs';

const DIR = at('packages/bizsim-pack/src/client/parts');
const GENERATED = at('packages/bizsim-pack/src/client/client.js');

test('client.js is the concatenation of the parts, in order', () => {
  const parts = fs.readdirSync(DIR).filter((name) => name.endsWith('.js')).sort();
  assert.ok(parts.length >= 10, 'the client source must stay split');
  const text = parts.map((name) => fs.readFileSync(path.join(DIR, name), 'utf8')).join('');
  assert.equal(fs.readFileSync(GENERATED, 'utf8'), text, 'client.js is stale; run pnpm build:client');
  assert.match(text, /^\/\/ GENERATED FILE/);
});

test('each client part stays under the reading budget and is named in the map', () => {
  const parts = fs.readdirSync(DIR).filter((name) => name.endsWith('.js')).sort();
  const map = fs.readFileSync(path.join(DIR, 'README.md'), 'utf8');
  for (const name of parts) {
    const lines = fs.readFileSync(path.join(DIR, name), 'utf8').split('\n').length;
    assert.ok(lines <= 400, `${name} is ${lines} lines (budget 400)`);
    assert.ok(map.includes(`\`${name}\``), `${name} is not in parts/README.md`);
  }
});
